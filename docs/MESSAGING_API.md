# SAWI Mobile — Messaging, Deals & Reviews API Integration Guide

> For the mobile app developer. Covers REST endpoints + Socket.IO real-time events for the messaging concept (conversation list, chat thread, block/delete chat, mark sold, buyer review flow, "didn't buy" decline).

---

## 1. Basics

| Item | Value |
|---|---|
| REST Base URL (local) | `http://localhost:5000/api/v1` |
| REST Base URL (prod) | `https://<your-domain>/api/v1` |
| Socket URL (local) | `ws://localhost:5000` (Socket.IO, default path `/socket.io`) |
| Uploaded images | Relative path from response (e.g. `/uploads/messages/xxx.webp`) → prepend server origin |
| Auth | `Authorization: Bearer <accessToken>` on every REST request |
| Socket auth | `auth: { token: "<accessToken>" }` or `?token=<accessToken>` or `Authorization` header |
| Content-Type | `application/json` (except image upload: `multipart/form-data`) |

### Token flow
1. `POST /api/v1/auth/login` → `{ user, accessToken, refreshToken, tokenType: "Bearer", expiresIn }`
2. Access token is short-lived (default `15m`).
3. `POST /api/v1/auth/refresh` with `{ "refreshToken": "<refreshToken>" }` → new tokens.
4. Reconnect the socket with a fresh token after refresh/re-login.

### Response envelope
Success:
```json
{ "success": true, "data": { }, "message": "..." }
```
Pagination meta (list endpoints): inside `data`:
```json
{
  "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
}
```
Error:
```json
{
  "success": false,
  "error": { "code": "USER_BLOCKED", "message": "You can't send messages in this conversation because one of you has blocked the other" }
}
```

### Common error codes
`VALIDATION_ERROR` (400), `UNAUTHORIZED` / `TOKEN_EXPIRED` / `INVALID_TOKEN` / `TOKEN_REVOKED` (401), `ACCOUNT_UNAVAILABLE` / `ACCOUNT_SUSPENDED` / `FORBIDDEN` / `USER_BLOCKED` / `SELLER_UNAVAILABLE` / `BUYER_NOT_CONTACTED` (403), `CONVERSATION_NOT_FOUND` / `LISTING_NOT_FOUND` / `USER_NOT_FOUND` / `DEAL_NOT_FOUND` (404), `LISTING_SOLD` / `LISTING_UNAVAILABLE` / `LISTING_ALREADY_SOLD` / `DEAL_ALREADY_COMPLETED` / `REVIEW_ALREADY_SUBMITTED` / `DEAL_DECLINED` (409), `RATE_LIMITED` (429).

---

## 2. Core Objects (response shapes)

### 2.1 Conversation (list item / detail)
```json
{
  "id": 2,
  "role": "seller",                     // "buyer" | "seller" (current user's role)
  "tab": "selling",                     // "buying" | "selling"
  "listing": {
    "id": 3,
    "title": "Toyota Corolla 2021",
    "price": 45000,
    "currency": "AED",
    "status": "active",                 // "active" | "sold"
    "primary_image": "/uploads/listings/....jpg"
  },
  "counterpart": {
    "id": 14,
    "name": "rabiyathbeevi2201",
    "avatar_url": "/uploads/avatars/....webp",
    "is_active_now": false,             // true if active within last 5 min
    "last_active_at": null
  },
  "last_message": {                     // null if no messages yet
    "id": 2,
    "sender_id": 3,
    "type": "text",                     // "text" | "image" | "system"
    "text": "Is this still available?",
    "image_url": null,
    "metadata": null,
    "is_mine": true,
    "created_at": "2026-12-29T09:22:17.248Z"
  },
  "unread_count": 0,
  "is_blocked_by_me": false,
  "is_blocked_by_other": false,
  "is_blocked": false,
  "can_send_message": true,
  "deal": null,                         // or Deal summary, see 2.4
  "last_message_at": "2026-12-29T09:22:17.000Z",
  "created_at": "2026-12-29T09:22:17.000Z",
  "updated_at": "2026-12-29T09:22:17.000Z",
  "permissions": {                      // included in detail responses
    "can_send_message": true,
    "can_mark_sold": true,
    "can_review": false,
    "can_decline": false,
    "can_dismiss_review": false,
    "can_block": true,
    "can_unblock": false
  }
}
```

### 2.2 Message
```json
{
  "id": 15,
  "conversation_id": 2,
  "sender_id": 3,                       // null for system messages
  "type": "text",                       // "text" | "image" | "system"
  "text": "Can we meet today?",         // null for image/system (system text is in text)
  "image_url": null,
  "metadata": null,                     // system events: { event, listing_id, buyer_id, seller_id }
  "is_mine": true,                      // false for system messages / other user
  "created_at": "2026-12-29T10:00:00.000Z"
}
```
System message `metadata.event` values: `listing_marked_sold`, `sale_declined`.

### 2.3 Deal (summary in conversation / full in deal endpoint)
```json
{
  "id": 1,
  "status": "marked_sold",              // "marked_sold" | "completed" | "declined"
  "final_price": 45000,
  "currency": "AED",
  "marked_sold_at": "...",
  "buyer_confirmed_at": null,
  "declined_at": null,
  "decline_reason": null,
  "review_dismissed": false,
  "review_dismissed_at": null,
  "has_review": false,
  "review": null                        // or { id, rating, comment, created_at }
}
```
Full deal (`GET /conversations/:id/deal`) additionally includes:
`conversation_id`, `listing_id`, `buyer_id`, `seller_id`, `can_mark_sold`, `can_review`, `can_decline`, `can_dismiss_review`.

### 2.4 Pending review card (`GET /reviews/pending`)
```json
{
  "deal_id": 1,
  "conversation_id": 2,
  "status": "marked_sold",
  "final_price": 45000,
  "currency": "AED",
  "marked_sold_at": "...",
  "review_dismissed": false,
  "review_dismissed_at": null,
  "listing": {
    "id": 3,
    "title": "Toyota Corolla 2021",
    "price": 45000,
    "currency": "AED",
    "status": "sold",
    "primary_image": "/uploads/listings/....jpg"
  },
  "seller": { "id": 3, "name": "Ahmed", "avatar_url": null }
}
```

### 2.5 Public profile (`GET /users/:id/profile`)
```json
{
  "id": 3,
  "name": "Ahmed",
  "avatar_url": null,
  "emirate": "Dubai",
  "city": "Dubai",
  "area_name": "Deira",
  "is_active_now": true,
  "last_active_at": "...",
  "member_since": "...",
  "rating": { "average": 4.8, "count": 12 },
  "stats": { "active_listings": 3, "sold_listings": 5 },
  "is_blocked_by_me": false,
  "is_blocked_by_them": false,
  "is_blocked": false,
  "reviews": [
    {
      "id": 7,
      "rating": 5,
      "comment": "Great seller",
      "created_at": "...",
      "listing": { "id": 3, "title": "Toyota Corolla 2021" },
      "reviewer": { "name": "Buyer", "avatar_url": null }
    }
  ]
}
```

---

## 3. REST Endpoint Reference

### 3.1 Conversations

| Method | Path | Purpose |
|---|---|---|
| GET | `/conversations?tab=all\|buying\|selling&search=&page=1&limit=20` | List conversations + tab counts |
| GET | `/conversations/unread-count` | Total/buying/selling unread counts |
| GET | `/conversations/quick-replies` | Quick reply chips (EN/AR via `Accept-Language: ar`) |
| POST | `/conversations` | Start or get an existing conversation for a listing |
| GET | `/conversations/:id` | Conversation detail + permissions |
| DELETE | `/conversations/:id` | Delete chat for current user (hides row + clears their history) |

**GET `/conversations`**
Response `data`:
```json
{
  "conversations": [ /* Conversation list items */ ],
  "pagination": { "page": 1, "limit": 20, "total": 2, "totalPages": 1 },
  "counts": {
    "all":     { "total": 2, "unread": 1 },
    "buying":  { "total": 1, "unread": 1 },
    "selling": { "total": 1, "unread": 0 }
  }
}
```
- `buying` = conversations where current user is buyer.
- `selling` = conversations where current user is seller.
- `search` matches other user's name, listing title, last message text.
- Sorted by most recent activity.
- **Empty chats are hidden** from the list and counts. A conversation appears only once it has at least one message visible to the current user (messages after that user's own clear time).
- Tab counts (`counts` / `unread-count`) follow the same visible-message rule.

**GET `/conversations/unread-count`**
```json
{ "counts": { "all": {"total":2,"unread":1}, "buying": {...}, "selling": {...} } }
```

**GET `/conversations/quick-replies`**
```json
{ "quick_replies": ["Can we meet today?", "Is this still available?", "Where can we meet?"] }
```

**POST `/conversations`**
- As **buyer**:
```json
{ "listing_id": 3, "text": "Is this still available?" }
```
- As **seller** (only for a buyer who already contacted you about this listing):
```json
{ "listing_id": 3, "buyer_id": 14, "text": "Hi, still interested?" }
```
`text` is optional. Status: `201` when newly created, `200` when existing conversation is returned/restored. Response `data`: Conversation detail (includes `permissions`).

Rules / errors:
- Listing must exist (**404 `LISTING_NOT_FOUND`**) and be **active**:
  - sold listing → **409 `LISTING_SOLD`** ("This item is already sold") — buyer never starts a chat on a sold item. Existing chats on a sold listing stay readable and show a "This item is sold." banner (`listing.status === 'sold'`).
  - any other non-active status → **409 `LISTING_UNAVAILABLE`**.
- Suspended seller → **403 `SELLER_UNAVAILABLE`**; suspended actor → **403 `ACCOUNT_SUSPENDED`** (REST auth middleware also rejects); blocked either way → **403 `USER_BLOCKED`**.
- Seller cannot cold-message strangers: seller `POST /conversations` with `buyer_id` only works when that buyer already has a conversation/enquiry on the listing, otherwise **403 `BUYER_NOT_CONTACTED`**. Only buyers can start brand-new chats.

**DELETE `/conversations/:id`**
```json
{ "id": 2, "deleted": true }
```
- Per-user delete (WhatsApp-style): hides the chat from the current user's list **and clears their visible history** via `buyer_cleared_at` / `seller_cleared_at`. The other participant's copy is untouched.
- `GET /conversations/:id/messages` only returns messages created **after** the user's clear time.
- If someone sends a new message later, the chat is restored to the list (`buyer_deleted_at` / `seller_deleted_at` cleared) but only the new message(s) after the clear time are shown — old messages do not come back.
- Delete also marks the existing history read, so cleared messages never show as unread.

### 3.2 Messages

| Method | Path | Purpose |
|---|---|---|
| GET | `/conversations/:id/messages?limit=50&before_id=` | Load chat history (chronological) |
| POST | `/conversations/:id/messages` | Send **text only** (image URLs are ignored/rejected) |
| POST | `/conversations/:id/messages/image` | Upload & send image (multipart) |
| POST | `/conversations/:id/read` | Mark conversation read |

**GET `/conversations/:id/messages`**
Response `data`:
```json
{
  "messages": [ /* oldest → newest */ ],
  "has_more": true,
  "next_before_id": 15,
  "last_read_message_id": 30,
  "unread_count": 0
}
```
- Also marks the conversation read for the current user.
- Infinite scroll up: call again with `before_id = next_before_id` when `has_more` is true.

**POST `/conversations/:id/messages`**
```json
{ "text": "Can we meet today?" }
```
- Aliases accepted: `message`, `body` (max 2000 chars). Text only — `type` and `image_url` are **not accepted**; images must go through `POST /conversations/:id/messages/image` so clients cannot inject external or other-user file URLs. Sending `type: "image"` / `image_url` without text fails validation (`400`).
- **Suspended account** → `403 ACCOUNT_SUSPENDED` (checked on every send, including socket sends; admin suspension also disconnects all live sockets for that user).
- **Rate limit:** max **30 messages per minute per user** (REST and socket share the same bucket) → `429 RATE_LIMITED` with retry hint in message. Image uploads count towards the same limit.
- Response `201`: Message object.

**POST `/conversations/:id/messages/image`**
`multipart/form-data`, file field `image` (or `file`). JPEG/PNG/WEBP/AVIF/HEIC, max 10 MB. Server converts to `.webp` under `/uploads/messages/` and returns `201` Message with `image_url`. This is the **only** way to create an image message. Also subject to account-status + rate-limit checks.

**POST `/conversations/:id/read`**
```json
{ "conversation_id": 2, "last_read_message_id": 30, "unread_count": 0 }
```

### 3.3 Block

| Method | Path | Purpose |
|---|---|---|
| POST | `/conversations/:id/block` | Block the other user in this chat |
| DELETE | `/conversations/:id/block` | Unblock them |
| GET | `/blocks` | List my blocked users |
| POST | `/blocks` | Block by user id: `{ "user_id": 14 }` |
| DELETE | `/blocks/:userId` | Unblock by user id |

Conversation-scoped block response:
```json
{ "conversation_id": 2, "user_id": 14, "blocked": true }
```
Rules:
- If either side blocked the other: `can_send_message = false`, `POST /messages` returns `403 USER_BLOCKED`, `POST /conversations` returns `403 USER_BLOCKED`.
- Existing chat remains visible in the list (with `is_blocked_by_me` / `is_blocked_by_other`).

### 3.4 Public profile

**GET `/users/:id/profile`** → Public profile object (section 2.5). No email/phone exposed.

### 3.5 Deal & review flow

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/conversations/:id/deal` | buyer/seller | Current deal (or `null`) |
| POST | `/conversations/:id/deal/mark-sold` | seller | Mark listing sold to this buyer |
| POST | `/conversations/:id/deal/decline` | buyer | "I didn't buy this item" |
| POST | `/conversations/:id/deal/review` | buyer | Submit review ("Rate now") |
| POST | `/conversations/:id/deal/dismiss-review` | buyer | "Not now" |
| GET | `/reviews/pending?page=1&limit=20&include_dismissed=false` | buyer | Pending review prompt cards |

**POST `/conversations/:id/deal/mark-sold`** (body optional — mobile UI sends no body / `{}`)
```json
{}
```
- No final-price prompt in the UI (matches Figma / OLX-style "mark as sold"). Backend defaults `final_price` to the listing price.
- `final_price` (optional number) is still accepted by the API for future use, e.g. `{ "final_price": 44000 }`.
Response:
```json
{
  "deal": { /* full deal, status "marked_sold" */ },
  "listing": { "id": 3, "status": "sold" },
  "message": { /* system message "The listing has been marked as sold." */ },
  "already_marked": false
}
```
- Fails `409 LISTING_ALREADY_SOLD` if another buyer already has an active/completed deal for this listing.
- Can be called again if a previous deal was `declined` (re-marks as sold).
- Buyer can also call this endpoint after seller marks? No — seller only (`403 FORBIDDEN`).

**POST `/conversations/:id/deal/decline`**
```json
{ "reason": "Changed my mind" }
```
Response: `{ deal, listing: { id, status: "active" }, message, already_declined }`
- Reverts listing to `active` if no other active/completed deal exists.
- Deal becomes `declined`; review is no longer allowed.

**POST `/conversations/:id/deal/review`**
```json
{ "rating": 5, "comment": "Smooth deal, item as described." }
```
- `rating`: number 1–5 (0.5 steps allowed), required.
- `comment`: optional, max 500 chars. Alias `review_text` accepted.
- Marks deal `completed` (`buyer_confirmed_at` set), inserts verified review linked to deal.
- Response `201`:
```json
{ "review": { /* review detail */ }, "deal": { /* full deal, status "completed" */ } }
```
- Duplicate → `409 REVIEW_ALREADY_SUBMITTED`; declined deal → `409 DEAL_DECLINED`.

**POST `/conversations/:id/deal/dismiss-review`**
```json
{ "deal": { /* full deal with review_dismissed: true */ } }
```
- Persists `review_dismissed_at`. Pending list excludes dismissed deals unless `include_dismissed=true`.

**GET `/reviews/pending`**
Response:
```json
{
  "pending_reviews": [ /* Pending review cards */ ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```
Only deals where current user is buyer, status `marked_sold`, no review yet, and not dismissed (by default).

---

## 4. Screen-by-Screen Mobile Flow

### 4.1 Conversation List screen (All / Buying / Selling + search)
```
App open
  ├─ GET /conversations?tab=all          → render list + counts
  ├─ GET /conversations/quick-replies    → preload chips (optional)
  └─ Socket connect                       → live updates
       on("message:new")                  → update last_message, unread badge, reorder
       on("conversation:updated")         → update row (block state / last message)
       on("conversation:new")             → add new row (or refetch list)
       on("user:blocked")                 → refresh affected rows
```
Tab switch → `GET /conversations?tab=buying|selling`.
Search (debounced) → `GET /conversations?tab=...&search=...`.
Pull-to-refresh → repeat list call.
Delete chat (swipe/menu) → `DELETE /conversations/:id` → remove row locally; `conversation:deleted` also emitted to current user's other devices.

### 4.2 Open chat thread
```
Tap conversation row
  ├─ GET /conversations/:id              → header listing card + counterpart + permissions + deal
  ├─ GET /conversations/:id/messages     → initial page (auto-marks read)
  ├─ socket emit "conversation:join" { conversation_id }
  └─ socket emit "message:read" { conversation_id } (if not already marked)
```
Older messages: `GET /conversations/:id/messages?before_id=<oldestLoadedId>&limit=50` → prepend.
Header "Active now": `counterpart.is_active_now` + update on socket `presence:update`.
View Profile card → `GET /users/:otherUserId/profile`.
Listing card tap → existing listing detail API (`GET /listings/:id`).
Safety notice: static UI text ("Meet in a public place and check the item before paying. Never send money in advance.")

### 4.3 Send message (text)
```
Socket connected:
  emit "message:send" { conversation_id, text, temp_id }  (Ack enabled)
  ├─ ack success → replace optimistic message with returned message
  └─ ack error   → show error, mark optimistic as failed

Fallback / HTTP only:
  POST /conversations/:id/messages { text }
```
Do NOT double-send: use either socket emit OR REST — if using socket, optimistic UI + ack is enough. Both path produce the same `message:new` broadcast.

Send image:
1. `POST /conversations/:id/messages/image` (multipart) → returns message with `image_url`.
2. Server broadcasts `message:new` over socket to both participants automatically.

While socket disconnected → use REST send. Reconnect → refetch messages after last known id (or full refresh).
Disable input if `permissions.can_send_message === false` or `is_blocked === true`.

### 4.4 Typing indicator
```
onChange(text input) → throttle: emit "typing:start" { conversation_id }
on send / blur / timeout → emit "typing:stop" { conversation_id }
Listen "typing:start" / "typing:stop" → show/hide "typing..." for other user
```
Typing events are ephemeral (not stored).

### 4.5 Read receipts
- Opening the thread calls `GET /messages`, which auto-marks read (returns `last_read_message_id`).
- Also emit `message:read` { conversation_id } via socket.
- Listen `message:read` → update message ticks / clear unread badge.
- `message:read` payload: `{ conversation_id, user_id, last_read_message_id, read_at }`.

### 4.6 Chat menu — View Profile / Block User / Delete Chat
- **View Profile** → `GET /users/:otherUserId/profile`
- **Block User** → `POST /conversations/:id/block` → set `permissions.can_send_message=false`, `can_block=false`, `can_unblock=true`, `is_blocked_by_me=true`
- **Unblock** → `DELETE /conversations/:id/block`
- **Delete Chat** → `DELETE /conversations/:id` → pop to list, remove row

Blocked UI state:
- Input replaced with "You can't send messages in this conversation" notice when `is_blocked` is true.
- On blocked send attempt REST returns `403 USER_BLOCKED`.

### 4.7 Mark as sold (seller)
```
Seller opens chat → permissions.can_mark_sold === true (no deal or deal declined)
  → confirm "Mark as sold to <buyer>?"
  → POST /conversations/:id/deal/mark-sold  { }   // no final-price prompt in UI; body optional
Response:
  deal.status = "marked_sold", listing.status = "sold"
  system message appended ("The listing has been marked as sold.")
  All sockets receive:
    message:new     → append system message to thread
    deal:updated    → event "marked_sold" → show "Deal closed" state
```
Buyer sees immediately (socket) the "Deal closed" + review prompt card in the chat:
- Title: "Deal closed" / "The listing has been marked as sold."
- "Ahmed marked this item as sold to you."
- "How Was Your Deal With Ahmed?" card with **Rate now / Not now / I didn't buy this item**.
Also surfaced via `GET /reviews/pending` (for the list/app badge).
If listing already sold to another buyer → `409 LISTING_ALREADY_SOLD`.

### 4.8 Buyer: Rate now → Submit review
From chat prompt or pending card:
```
Tap "Rate now" → open "Rate Your Deal" screen
  Inputs: rating (1–5 stars, optionally 0.5) + comment (optional, 0/500)
  Done → POST /conversations/:id/deal/review { rating, comment }
Response:
  deal.status = "completed", review saved, seller rating updated
  UI → "Thanks For Your Review" + "Verified purchase. Your review is public & shows on <seller>'s profile."
  Socket deal:updated (event "reviewed") updates seller & buyer chat state
```
Errors: `REVIEW_ALREADY_SUBMITTED`, `DEAL_DECLINED`, `DEAL_NOT_REVIEWABLE`.

### 4.9 Buyer: "Not now"
```
POST /conversations/:id/deal/dismiss-review
→ deal.review_dismissed = true; hide prompt for this deal.
→ Pending reviews list excludes it afterwards (unless include_dismissed=true).
```

### 4.10 Buyer: "I didn't buy this item"
```
Confirm dialog: "Didn't Buy This Item?" → "Yes, I didn't buy it" | "Cancel"
  → POST /conversations/:id/deal/decline { reason? }
Response:
  deal.status = "declined", listing.status = "active" (if no other deal)
  system message appended ("The buyer confirmed they didn't buy this item.")
  Socket deal:updated (event "declined")
No review allowed after decline.
Seller can mark sold again later → new "marked_sold" cycle.
```

### 4.11 App-level pending review badge / prompt
Call `GET /reviews/pending` on app launch / returning to foreground (buyer only).
- Non-empty → show "How was your deal?" prompt card/popup.
- Also listen `deal:updated` for live changes while app open.

---

## 5. Socket.IO Integration

### 5.1 Connect
```js
import { io } from "socket.io-client";

const socket = io(BASE_ORIGIN, {
  auth: { token: accessToken },   // e.g. ws://localhost:5000
  transports: ["websocket"],       // optional
});
```
On success server emits:
```json
// event: session:ready
{ "user_id": 3, "connected_at": "2026-12-29T10:00:00.000Z" }
```
On auth failure, connection is rejected with `connect_error` (`data.code`: `UNAUTHORIZED` / `TOKEN_EXPIRED` / `INVALID_TOKEN` / `TOKEN_REVOKED` / `ACCOUNT_UNAVAILABLE`). On that: refresh/re-login and reconnect.

### 5.2 Client → Server events
All support optional acknowledgement callback; ack shape is either:
```json
{ "success": true, "data": { } }
```
or
```json
{ "success": false, "error": { "code": "…", "message": "…" } }
```

| Event | Payload | Ack data | Notes |
|---|---|---|---|
| `conversation:join` | `{ conversation_id }` | `{ conversation_id }` | Optional; events are already delivered to the user's personal room |
| `conversation:leave` | `{ conversation_id }` | `{ conversation_id }` | |
| `message:send` | `{ conversation_id, text, temp_id? }` (text only — `type`/`image_url` ignored) | Message object (+ `temp_id`) | Same rules as REST send (`USER_BLOCKED`, `ACCOUNT_SUSPENDED`, `RATE_LIMITED`). Images must use the REST upload endpoint |
| `message:read` | `{ conversation_id }` | `{ conversation_id, last_read_message_id, unread_count: 0 }` | |
| `typing:start` | `{ conversation_id }` | `{ conversation_id }` | Forwarded only to other participant |
| `typing:stop` | `{ conversation_id }` | `{ conversation_id }` | |
| `presence:ping` | none | `{ user_id }` | Keep-alive for presence (optional; socket connection already updates presence) |

### 5.3 Server → Client events

| Event | Payload | When |
|---|---|---|
| `session:ready` | `{ user_id, connected_at }` | Socket authenticated |
| `message:new` | `{ conversation_id, message }` | New text/image/system message (sent to both participants, including sender's other devices) |
| `conversation:updated` | `{ conversation_id, last_message?, last_message_at?, is_blocked? }` | New message, block/unblock |
| `conversation:new` | `{ conversation_id, created_by }` | New chat created without an initial message |
| `conversation:deleted` | `{ conversation_id }` | Current user deleted chat on another device |
| `message:read` | `{ conversation_id, user_id, last_read_message_id, read_at }` | A participant read the chat |
| `deal:updated` | `{ conversation_id, event, deal, listing?, review? }` | `event`: `marked_sold` \| `declined` \| `reviewed` \| `review_dismissed` |
| `presence:update` | `{ user_id, is_active_now, last_active_at }` | A conversation partner connects/disconnects |
| `typing:start` / `typing:stop` | `{ conversation_id, user_id }` | Other participant typing |
| `user:blocked` | `{ user_id, blocker_id, is_blocked }` | Block/unblock state changed (sent to both users) |

Notes:
- You do not need `conversation:join` to receive events — every event is delivered to a personal room `user:<id>` on all of that user's connected devices.
- `message:new` from REST send and socket send behave identically.
- On reconnect: reconnect with fresh token, refetch conversation list + open thread messages to reconcile missed events, then re-join the open conversation room.

---

## 6. Flow Sequence (happy path)

```mermaid
sequenceDiagram
    participant B as Buyer App
    participant API as REST API
    participant S as Socket.IO
    participant SE as Seller App

    B->>S: connect (token)
    SE->>S: connect (token)
    B->>API: GET /conversations
    API-->>B: list + counts
    B->>S: emit message:send { conversation_id, text, temp_id }
    S-->>B: ack { success, data: message }
    S-->>B: message:new
    S-->>SE: message:new
    S-->>SE: conversation:updated
    SE->>S: emit message:read { conversation_id }
    S-->>B: message:read
    SE->>S: emit typing:start { conversation_id }
    S-->>B: typing:start
    SE->>API: POST /conversations/:id/deal/mark-sold
    API-->>SE: deal (marked_sold) + system message
    S-->>B: message:new (system)
    S-->>B: deal:updated (marked_sold)
    S-->>SE: deal:updated (marked_sold)
    B->>API: GET /reviews/pending
    API-->>B: pending review card
    B->>API: POST /conversations/:id/deal/review { rating, comment }
    API-->>B: review + deal (completed)
    S-->>B: deal:updated (reviewed)
    S-->>SE: deal:updated (reviewed)
```

---

## 7. Integration Checklist for Mobile

- [ ] Store tokens securely; attach Bearer token via interceptor; refresh on 401 `TOKEN_EXPIRED`.
- [ ] Connect socket after login; disconnect on logout; reconnect with fresh token.
- [ ] Conversation list: use `GET /conversations` (`last_message`, `unread_count`, `counts`); update from `message:new`, `conversation:updated`, `conversation:new`, `message:read`.
- [ ] Chat: load `GET /conversations/:id` + `GET /conversations/:id/messages`; paginate older with `before_id`.
- [ ] Load `GET /conversations/:id/messages` (only messages after your own delete/clear time are returned; empty chats never appear in list).
- [ ] Send via `message:send` (with Ack + `temp_id`) or REST — text only. Images only via REST multipart upload.
- [ ] Handle `429 RATE_LIMITED` (30 msgs/min), `403 ACCOUNT_SUSPENDED` (suspended mid-session; admin also force-disconnects sockets), `409 LISTING_SOLD` / `LISTING_UNAVAILABLE`, `403 SELLER_UNAVAILABLE` / `BUYER_NOT_CONTACTED`.
- [ ] If conversation detail has `listing.status === 'sold'` (and no active deal banner), show "This item is sold." banner.
- [ ] Delete chat → clears only my copy/history (per-user `cleared_at`); chat reappears only if a new message arrives, showing only new messages.
- [ ] Respect `permissions.can_send_message`, `is_blocked` before allowing input.
- [ ] Typing events throttled (start once, stop on send/blur/timeout).
- [ ] Presence: `counterpart.is_active_now` + `presence:update`; treat active within 5 minutes as "Active now".
- [ ] Show safety notice in chat thread.
- [ ] Seller: show "Mark as sold" only when `permissions.can_mark_sold`.
- [ ] Buyer: handle deal prompt states using `deal.status`, `has_review`, `review_dismissed`, `permissions.can_review/can_decline/can_dismiss_review`.
- [ ] Call `GET /reviews/pending` on app foreground for pending review prompt; handle "Rate now", "Not now", "I didn't buy it".
- [ ] Handle all error codes (toast/snackbar) with `error.message`.
- [ ] Image URLs are relative; prepend server origin. Use `primary_image ?? placeholder` in lists.

---

## 8. Suggested Testing Order (Postman / app)

1. Login two users (seller + buyer).
2. Seller has listing → buyer `POST /conversations` with `listing_id`.
3. Open chat, send messages both ways through socket (`message:send` → listen `message:new`).
4. Images via multipart endpoint.
5. Typing + read receipts.
6. Seller `POST .../deal/mark-sold` → buyer sees system message + review prompt (`deal:updated`, `GET /reviews/pending`).
7. Buyer reviews (`POST .../deal/review`) → seller profile rating updates.
8. Repeat another deal: buyer declines (`POST .../deal/decline`) → listing returns `active`.
9. Repeat another deal: buyer dismisses (`POST .../deal/dismiss-review`).
10. Block → send returns 403 → unblock.
11. Delete chat → chat disappears from my list and my history is cleared; when the other user sends a new message, the chat reappears showing only the new message (old messages stay hidden for me).
12. Check `GET /users/:id/profile`.
