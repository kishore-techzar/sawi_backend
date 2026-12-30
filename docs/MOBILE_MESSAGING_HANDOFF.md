# SAWI Mobile — Messaging Handoff (Screens ↔ APIs ↔ Socket.IO)

> Give this doc + `MESSAGING_API.md` to the mobile developer.
> A working reference implementation of all screens/flows lives in the admin web app at **`/messages`** (`Frontend/SAWI-Admin-Panel/src/pages/messages/`), using the same REST + Socket.IO contract.

---

## 1. Connection basics

| Item | Local value |
|---|---|
| REST base | `http://localhost:5000/api/v1` |
| Socket origin | `http://localhost:5000` (Socket.IO, default path `/socket.io`) |
| Auth header | `Authorization: Bearer <userAccessToken>` |
| Socket auth | `io(origin, { auth: { token: userAccessToken } })` |
| Images | Response values like `/uploads/...` are relative → prepend server origin |
| Token lifetime | access `15m` → refresh via `POST /auth/refresh { refreshToken }` → reconnect socket with new token |

Login: `POST /api/v1/auth/login` `{ email, password, rememberMe }` → `data = { user, accessToken, refreshToken, tokenType, expiresIn }`.

All REST responses are wrapped: `{ success, data, message }`; errors: `{ success: false, error: { code, message } }`.

---

## 2. Screen → API / Socket map (Figma)

### Screen 1 — Messages list (All / Buying / Selling, search, empty state)
| Need | Call |
|---|---|
| Rows + tab counts | `GET /conversations?tab=all\|buying\|selling&search=&page=1&limit=20` |
| Tab badge counts only | `GET /conversations/unread-count` |
| Quick replies preload (optional) | `GET /conversations/quick-replies` (`Accept-Language: ar` for Arabic) |

Row data mapping:
- avatar / name → `counterpart.avatar_url`, `counterpart.name` (add active green dot if `counterpart.is_active_now`)
- `Buying` / `Selling` chip → `role === 'buyer' ? 'Buying' : 'Selling'` (or `tab`)
- listing title under name → `listing.title`
- message preview → `last_message.text`; if `last_message.is_mine` prefix `"You: "`; if `last_message.type === 'image'` show `Photo`; if `null` show `No messages yet`
- timestamp → `last_message_at` (relative "2m / 1h / Yesterday")
- red unread bubble → `unread_count`
- tab counts → `counts.all / counts.buying / counts.selling` `{ total, unread }`
- empty state → when `conversations.length === 0`: "No Messages Yet — When you message a seller or a buyer contacts you, chats will show up here."
- only conversations with at least one visible message are returned (empty chats are hidden; after delete/clear only messages newer than your clear time count).

Live updates: listen `message:new` (update preview, unread, reorder to top), `conversation:new` (refetch list), `conversation:updated` (block state / last_message), `conversation:deleted` (remove row), `message:read` (unread state), `user:blocked` (refresh rows).
Delete chat (swipe/menu): `DELETE /conversations/:id` → remove row locally + **clears your history** (per-user `buyer_cleared_at` / `seller_cleared_at`). The other user keeps their copy. If they message again the chat comes back showing only new messages.

Start chat: `POST /conversations { listing_id, text? }` — buyers only can start new chats. Seller `{ listing_id, buyer_id }` works only if the buyer already contacted them about that listing (`403 BUYER_NOT_CONTACTED` otherwise). Listing must be active: sold → `409 LISTING_SOLD`, other → `409 LISTING_UNAVAILABLE`; suspended seller → `403 SELLER_UNAVAILABLE`; suspended actor → `403 ACCOUNT_SUSPENDED`.

### Screen 2 — Empty "No Messages Yet"
No extra API. Render when list is empty and not loading.

### Screen 3 — Empty chat ("Say Hi To …")
No extra API. Render when a conversation has `messages.length === 0`: title `Say Hi To {counterpart.name}`, quick replies row from `/conversations/quick-replies`, safety notice for buyers:
> "Meet in a public place and check the item before paying. Never send money in advance."

### Screen 4 — Chat thread
On open:
1. `GET /conversations/:id` → header (`counterpart.name`, `avatar_url`, `is_active_now`, `last_active_at`), listing card (`listing.*`), `permissions`, `deal`
2. `GET /conversations/:id/messages?limit=50` → `messages` oldest→newest, `has_more`, `next_before_id` (this call **auto-marks read** and emits `message:read`)
3. socket: `emit('conversation:join', { conversation_id })` (optional), `emit('message:read', { conversation_id })`
4. older history: `GET /conversations/:id/messages?before_id=<oldestLoadedId>&limit=50` when `has_more` (prepend; keep scroll position)

Bubbles:
- `message.is_mine` → right maroon bubble; else left dark bubble
- `created_at` → time + day divider (`Today` / `Yesterday` / `23 September`)
- `type === 'system'` → centered chip (`message.text`)
- `type === 'image'` → `<Image source={{ uri: origin + image_url }} />`
- read ticks for mine: single check when sent; double check when `message.id <= last_read_message_id` received from other user's `message:read` event

Header "Active now": `counterpart.is_active_now` + `presence:update`.

### Screen 5 — Send message / typing / failed send
Choose ONE send path per message (do not do both):

**A. Socket (recommended, optimistic UI)**
```js
const tempId = `temp-${Date.now()}`;
socket.timeout(10000).emit(
  'message:send',
  { conversation_id: id, text, temp_id: tempId },
  (timeoutErr, ack) => {
    if (timeoutErr || !ack?.success) {
      // keep bubble, mark failed + "Tap to retry" (ack?.error?.code === 'USER_BLOCKED' etc.)
      return;
    }
    // replace optimistic message (tempId) with ack.data (real Message)
  }
);
```
The server broadcasts `message:new` to **both** participants (and sender's other devices). Dedupe by `message.id`.

**B. REST fallback (socket disconnected)**
`POST /conversations/:id/messages` `{ text }` → returns `Message` (201); server still broadcasts `message:new`.

**Text only on both paths:** `POST /messages` and socket `message:send` accept **text only** — `type` / `image_url` are ignored/rejected, so never send images this way. Image messages only come from the upload endpoint below.

**Limits / security rules:**
- Suspended account (even if suspended while socket is open) → send fails `403 ACCOUNT_SUSPENDED`; admin also force-disconnects all sockets of the suspended user.
- Rate limit: **30 messages per minute per user** across REST + socket (image uploads included) → `429 RATE_LIMITED` with retry time in message.

Image: `POST /conversations/:id/messages/image` multipart field `image` (or `file`), max 10 MB, JPEG/PNG/WEBP/AVIF/HEIC. Server converts to `.webp`, returns `Message` with `image_url`; `message:new` is broadcast automatically.

Typing indicator:
```
onChange (throttle) → emit('typing:start', { conversation_id })
send/blur/1.8s idle → emit('typing:stop', { conversation_id })
listen typing:start/typing:stop → show "{counterpart.name} is typing…" (auto-hide after ~4s)
```

Blocked state (`is_blocked`, `can_send_message === false`): disable composer. If `is_blocked_by_me` → replace composer with "You blocked {name}." + `Unblock` button (`DELETE /conversations/:id/block`). If `is_blocked_by_other` → "You can't send messages in this conversation." `POST messages` would return `403 USER_BLOCKED`.

### Screen 6 — Chat menu (View Profile / Block User / Delete Chat)
| Action | Call |
|---|---|
| View Profile | `GET /users/:counterpartId/profile` (no email/phone exposed) |
| Block | `POST /conversations/:id/block` → refresh conversation; `permissions.can_block=false`, `can_unblock=true` |
| Unblock | `DELETE /conversations/:id/block` |
| Delete Chat | `DELETE /conversations/:id` → pop to list, remove row, clear my history; other user's copy stays intact |
| My blocked list | `GET /blocks` · `POST /blocks { user_id }` · `DELETE /blocks/:userId` |

Events: `user:blocked { user_id, blocker_id, is_blocked }` to both users; `conversation:updated { conversation_id, is_blocked }`.

### Screen 7 — Seller marks item as sold
Show "Mark as sold" only when `permissions.can_mark_sold === true` (seller + no deal yet or previous deal `declined`).
```
POST /conversations/:id/deal/mark-sold   { }   // no body needed; backend defaults final_price to the listing price
// Mobile UI is a simple confirm ("Mark as sold to <buyer>?") — no final-price prompt. `final_price` stays optional in the API only for future use.
```
Response: `{ deal, listing: { id, status: 'sold' }, message: <system message>, already_marked }`.
Both users receive via socket: `message:new` (system bubble "The listing has been marked as sold.") + `deal:updated { event: 'marked_sold', deal, listing }`.
Errors: `403 FORBIDDEN` (not seller), `409 LISTING_ALREADY_SOLD`, `409 DEAL_ALREADY_COMPLETED`.

### Screen 8 — Buyer review prompt card (in chat)
Show when `permissions.can_review === true` (buyer + `deal.status === 'marked_sold'` + `!deal.has_review`) and `!deal.review_dismissed`.
Banner: "{seller name} marked this item as sold to you."
Card: "How Was Your Deal With {seller name}?" + buttons:

| Button | Call | Result |
|---|---|---|
| Rate now | open rating UI → `POST /conversations/:id/deal/review { rating (1–5, 0.5 steps), comment? (≤500) }` | `deal.status = 'completed'`, review saved; socket `deal:updated { event: 'reviewed' }` |
| Not now | `POST /conversations/:id/deal/dismiss-review` | `deal.review_dismissed = true`; prompt hidden; socket `deal:updated { event: 'review_dismissed' }` |
| I didn't buy this item | `POST /conversations/:id/deal/decline { reason? }` | `deal.status = 'declined'`, listing back to `active` if no other deal; system message; socket `deal:updated { event: 'declined' }` |

App-level prompt: `GET /reviews/pending?page=1&limit=20` on app launch/foreground (buyer only); response `{ pending_reviews: [...], pagination }`.

Completed state: banner "Deal completed" + review stars/comment from `deal.review`; seller cannot mark sold again (`409 DEAL_ALREADY_COMPLETED`).

---

## 3. Socket.IO contract (summary)

Client → Server (all support optional ack `{ success, data }` / `{ success:false, error:{ code, message } }`):

| Event | Payload | Purpose |
|---|---|---|
| `conversation:join` / `conversation:leave` | `{ conversation_id }` | optional room join |
| `message:send` | `{ conversation_id, text, temp_id? }` (text only) | send message in realtime; `type`/`image_url` ignored |
| `message:read` | `{ conversation_id }` | mark read + broadcast receipt |
| `typing:start` / `typing:stop` | `{ conversation_id }` | forwarded to other participant only |
| `presence:ping` | — | optional keep-alive |

Server → Client (sent to every device of the user — `conversation:join` is **not** required):

| Event | Payload | When |
|---|---|---|
| `session:ready` | `{ user_id, connected_at }` | socket authenticated |
| `message:new` | `{ conversation_id, message }` | new text/image/system message (both participants) |
| `conversation:updated` | `{ conversation_id, last_message?, last_message_at?, is_blocked? }` | message / block change |
| `conversation:new` | `{ conversation_id, created_by }` | new chat created without initial text |
| `conversation:deleted` | `{ conversation_id }` | deleted on another device |
| `message:read` | `{ conversation_id, user_id, last_read_message_id, read_at }` | participant read the chat |
| `deal:updated` | `{ conversation_id, event, deal, listing?, review? }` | `marked_sold \| declined \| reviewed \| review_dismissed` |
| `presence:update` | `{ user_id, is_active_now, last_active_at }` | partner connects/disconnects |
| `typing:start` / `typing:stop` | `{ conversation_id, user_id }` | other participant typing |
| `user:blocked` | `{ user_id, blocker_id, is_blocked }` | block/unblock to both users |

Mobile socket connect example:
```js
import { io } from 'socket.io-client';

const socket = io(BASE_ORIGIN, {
  auth: { token: accessToken },
  transports: ['websocket'],
  reconnection: true,
});

socket.on('session:ready', (e) => console.log('ready', e.user_id));
socket.on('connect_error', (err) => {
  // err.data.code: UNAUTHORIZED | TOKEN_EXPIRED | INVALID_TOKEN | TOKEN_REVOKED | ACCOUNT_UNAVAILABLE
  // refresh token or re-login, then reconnect
});
```
On reconnect: reconnect with fresh token, refetch `GET /conversations` and the open chat's `GET /messages`, then re-join `conversation:join`.

---

## 4. Client state rules (to avoid common bugs)

1. **One source of truth per message**: dedupe by `message.id`. Socket `message:new` also fires for messages you sent via REST or socket ack.
2. **Optimistic send**: show bubble with `status: 'sending'`, replace on ack (`temp_id`), mark `failed` + "Tap to retry" on ack error/timeout (retry via REST or re-emit).
3. **Unread count**: server increments for the receiver on `message:new`. While a chat is open, send `message:read` on incoming `message:new` (or after `GET messages`) so the row stays at `0`.
4. **Read ticks**: `message:read` payload's `user_id` tells who read. If `user_id !== myId`, store `last_read_message_id` for that conversation and render double ticks for my messages with `id <= last_read_message_id`.
5. **Presence**: show green dot with `counterpart.is_active_now`; patch from `presence:update` where `payload.user_id === counterpart.id`.
6. **Deal state**: update `deal`/`listing` from `deal:updated`, then refetch `GET /conversations/:id` to refresh `permissions` (`can_mark_sold`, `can_review`, `can_decline`, `can_dismiss_review`).
7. **Block**: after block/unblock call or `user:blocked`/`conversation:updated`, refetch conversation detail for fresh `is_blocked*` flags and permissions.
8. **Images**: always prepend server origin to `/uploads/...` paths.
9. **Video listing images**: some `primary_image` values are `.mp4`; render a video/thumbnail placeholder instead of `<Image>` when the extension is mp4/webm/mov.
10. **Errors**: show `error.message`; `403 USER_BLOCKED`, `403 ACCOUNT_SUSPENDED`, `403 SELLER_UNAVAILABLE`, `403 BUYER_NOT_CONTACTED`, `409 LISTING_SOLD`, `409 LISTING_UNAVAILABLE`, `409 LISTING_ALREADY_SOLD`, `409 REVIEW_ALREADY_SUBMITTED`, `409 DEAL_DECLINED`, `429 RATE_LIMITED`, `401` → refresh token.
11. **Sold listing banner**: if detail has `listing.status === 'sold'` (and deal isn't `marked_sold`), show "This item is sold." in chat.
12. **Delete/clear**: after `DELETE /conversations/:id`, clear local messages; reopened chat only loads messages after your clear time. New message from the other side restores the chat with only new messages.

---

## 5. Postman / device test order

1. Login seller (`rabiyathbeevi859@gmail.com`, id 3) and buyer (`rabiyathbeevi2201@gmail.com`, id 14) in two clients/tabs.
2. Seller list (Selling tab) shows 2 chats; buyer list (Buying tab) shows the same 2 chats.
3. Buyer opens chat → seller sees message + unread; buyer sees double ticks when seller reads.
4. Typing indicator both directions; image upload; quick reply chips.
5. Seller marks sold → both see system message + `deal:updated`; buyer sees review prompt.
6. Buyer: Rate now (submits review), or Not now (dismiss), or I didn't buy (decline → listing active again, seller can mark sold again).
7. View Profile modal; Block (composer replaced with Unblock); Unblock; Delete chat (row removed + history cleared for me; reappears on new message with only the new message).
8. `GET /reviews/pending` (buyer token) after mark-sold before review.
9. Check token expiry flow: wait 15 min / refresh token → socket reconnects, lists still load.

Reference UI: admin panel → **Messages** page (`/messages`) with session login, event log, and the screen → API map.
