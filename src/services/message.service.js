import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';
import pool from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { emitToUser, emitToUsers } from '../realtime/emitter.js';
import {
    touchUserActivityModel,
    findListingForConversationModel,
    findUserBasicModel,
    findConversationBetweenModel,
    createConversationModel,
    getConversationRawByIdModel,
    restoreConversationForUserModel,
    deleteConversationForUserModel,
    listConversationsModel,
    getConversationDetailRowModel,
    getUnreadCountsMapModel,
    getConversationSummaryCountsModel,
    listMessagesModel,
    insertMessageModel,
    markConversationReadModel,
    getBlockRelationsModel,
    getBlockStatusModel,
    blockUserModel,
    unblockUserModel,
    listBlockedUsersModel,
} from '../models/message.model.js';

const QUICK_REPLIES = {
    en: ['Can we meet today?', 'Is this still available?', 'Where can we meet?'],
    ar: ['هل يمكننا الالتقاء اليوم؟', 'هل هذا المنتج لا يزال متاحاً؟', 'أين يمكننا الالتقاء؟'],
};

const parseMetadata = (value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === 'object') return value;
    try {
        return JSON.parse(value);
    } catch {
        return null;
    }
};

/* ------------------------------ Message rate limit ---------------------------- */
// Applied inside sendMessage / sendImageMessage so it covers BOTH REST and Socket.IO.
const MESSAGE_RATE_LIMIT_MAX = 30; // messages
const MESSAGE_RATE_WINDOW_MS = 60 * 1000; // per 60 seconds, per user
const MESSAGE_MAX_LENGTH = 2000;
const messageRateBuckets = new Map();

const assertMessageRateLimit = (userId) => {
    const now = Date.now();
    const key = Number(userId);
    const stamps = (messageRateBuckets.get(key) || []).filter(
        (t) => now - t < MESSAGE_RATE_WINDOW_MS
    );

    if (stamps.length >= MESSAGE_RATE_LIMIT_MAX) {
        const retryAfterSeconds = Math.max(
            1,
            Math.ceil((MESSAGE_RATE_WINDOW_MS - (now - stamps[0])) / 1000)
        );
        messageRateBuckets.set(key, stamps);
        const err = new AppError(
            429,
            'RATE_LIMITED',
            `You are sending messages too quickly. Please try again in ${retryAfterSeconds}s.`
        );
        err.retryAfter = retryAfterSeconds;
        throw err;
    }

    stamps.push(now);
    messageRateBuckets.set(key, stamps);

    // Opportunistic cleanup so the map cannot grow forever
    if (messageRateBuckets.size > 5000) {
        for (const [k, v] of messageRateBuckets) {
            if (!v.length || now - v[v.length - 1] >= MESSAGE_RATE_WINDOW_MS) {
                messageRateBuckets.delete(k);
            }
        }
    }
};

const formatMessage = (row, currentUserId) => {
    if (!row) return null;
    return {
        id: Number(row.id),
        conversation_id: Number(row.conversation_id),
        sender_id: row.sender_id === null || row.sender_id === undefined ? null : Number(row.sender_id),
        type: row.type,
        text: row.body,
        image_url: row.image_url,
        metadata: parseMetadata(row.metadata),
        is_mine:
            row.sender_id !== null &&
            row.sender_id !== undefined &&
            Number(row.sender_id) === Number(currentUserId),
        created_at: row.created_at,
    };
};

const formatDealSummary = (row) => {
    if (!row.deal_id) return null;
    return {
        id: Number(row.deal_id),
        status: row.deal_status,
        final_price:
            row.deal_final_price === null || row.deal_final_price === undefined
                ? null
                : Number(row.deal_final_price),
        currency: row.deal_currency,
        marked_sold_at: row.deal_marked_sold_at,
        buyer_confirmed_at: row.deal_buyer_confirmed_at,
        declined_at: row.deal_declined_at,
        decline_reason: row.deal_decline_reason,
        review_dismissed: Boolean(row.deal_review_dismissed_at),
        review_dismissed_at: row.deal_review_dismissed_at,
        has_review: Boolean(row.review_id),
        review: row.review_id
            ? {
                  id: Number(row.review_id),
                  rating: Number(row.review_rating),
                  comment: row.review_text,
                  created_at: row.review_created_at,
              }
            : null,
    };
};

const formatConversationRow = (
    row,
    currentUserId,
    { unreadCount = 0, isBlockedByMe = false, isBlockedByOther = false } = {}
) => {
    const isBuyer = Number(row.buyer_id) === Number(currentUserId);

    const counterpart = isBuyer
        ? {
              id: Number(row.seller_id),
              name: row.seller_name,
              avatar_url: row.seller_avatar_url,
              is_active_now: Boolean(row.seller_is_active_now),
              last_active_at: row.seller_last_active_at,
          }
        : {
              id: Number(row.buyer_id),
              name: row.buyer_name,
              avatar_url: row.buyer_avatar_url,
              is_active_now: Boolean(row.buyer_is_active_now),
              last_active_at: row.buyer_last_active_at,
          };

    // Hide a stale last_message preview for a user who cleared/deleted the chat
    // and hasn't received a newer message yet.
    const clearedMessageId = Number(
        isBuyer ? row.buyer_cleared_message_id : row.seller_cleared_message_id
    );
    const showLastMessage =
        row.last_message_id && Number(row.last_message_id) > (clearedMessageId || 0);

    const lastMessage = showLastMessage
        ? {
              id: Number(row.last_message_id),
              sender_id:
                  row.last_message_sender_id === null || row.last_message_sender_id === undefined
                      ? null
                      : Number(row.last_message_sender_id),
              type: row.last_message_type,
              text: row.last_message_body,
              image_url: row.last_message_image_url,
              metadata: parseMetadata(row.last_message_metadata),
              is_mine:
                  row.last_message_sender_id !== null &&
                  row.last_message_sender_id !== undefined &&
                  Number(row.last_message_sender_id) === Number(currentUserId),
              created_at: row.last_message_created_at,
          }
        : null;

    const blocked = Boolean(isBlockedByMe || isBlockedByOther);

    return {
        id: Number(row.id),
        role: isBuyer ? 'buyer' : 'seller',
        tab: isBuyer ? 'buying' : 'selling',
        listing: {
            id: Number(row.listing_id),
            title: row.listing_title,
            price: Number(row.listing_price),
            currency: row.listing_currency,
            status: row.listing_status,
            primary_image: row.listing_primary_image || null,
        },
        counterpart,
        last_message: lastMessage,
        unread_count: Number(unreadCount || 0),
        is_blocked_by_me: Boolean(isBlockedByMe),
        is_blocked_by_other: Boolean(isBlockedByOther),
        is_blocked: blocked,
        can_send_message: !blocked,
        deal: formatDealSummary(row),
        last_message_at: row.last_message_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
    };
};

class MessageService {
    async touchActivity(userId) {
        await touchUserActivityModel(userId);
    }

    /**
     * Re-check account status at action time (sockets stay connected across admin
     * changes, so we cannot rely only on handshake / REST middleware checks).
     */
    async assertActiveUser(userId) {
        const user = await findUserBasicModel(userId);
        if (!user || user.status !== 'active') {
            throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account is suspended or inactive');
        }
        return user;
    }

    _participantIds(conversation) {
        return [Number(conversation.buyer_id), Number(conversation.seller_id)];
    }

    _emitMessageCreated(conversation, message) {
        if (!conversation || !message) return;
        const conversationId = Number(conversation.id);
        const payload = { conversation_id: conversationId, message };
        emitToUsers(this._participantIds(conversation), 'message:new', payload);
        emitToUsers(this._participantIds(conversation), 'conversation:updated', {
            conversation_id: conversationId,
            last_message: message,
            last_message_at: message.created_at,
        });
    }

    _emitReadReceipt(conversation, readerId, lastReadMessageId) {
        if (!conversation) return;
        emitToUsers(this._participantIds(conversation), 'message:read', {
            conversation_id: Number(conversation.id),
            user_id: Number(readerId),
            last_read_message_id: Number(lastReadMessageId || 0),
            read_at: new Date().toISOString(),
        });
    }

    async assertConversationAccess(conversationId, userId, { allowDeleted = false } = {}) {
        const conversation = await getConversationRawByIdModel(conversationId);
        if (!conversation) {
            throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
        }

        const isBuyer = Number(conversation.buyer_id) === Number(userId);
        const isSeller = Number(conversation.seller_id) === Number(userId);
        if (!isBuyer && !isSeller) {
            // Do not reveal that the conversation exists to non-participants
            throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
        }

        const deletedAt = isBuyer ? conversation.buyer_deleted_at : conversation.seller_deleted_at;
        if (!allowDeleted && deletedAt) {
            throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
        }

        return {
            conversation,
            isBuyer,
            isSeller,
            otherUserId: isBuyer ? conversation.seller_id : conversation.buyer_id,
        };
    }

    async assertNotBlocked(userId, otherUserId) {
        const block = await getBlockStatusModel(userId, otherUserId);
        if (block.is_blocked_by_me || block.is_blocked_by_other) {
            throw new AppError(
                403,
                'USER_BLOCKED',
                "You can't send messages in this conversation because one of you has blocked the other"
            );
        }
        return block;
    }

    getQuickReplies(lang = 'en') {
        return QUICK_REPLIES[lang] || QUICK_REPLIES.en;
    }

    async getUnreadCounts(userId) {
        await this.touchActivity(userId);
        return await getConversationSummaryCountsModel(userId);
    }

    async listConversations(userId, query = {}) {
        await this.touchActivity(userId);

        const { rows, pagination } = await listConversationsModel({
            userId,
            tab: query.tab || 'all',
            search: query.search || '',
            page: query.page || 1,
            limit: query.limit || 20,
        });

        const conversationIds = rows.map((r) => Number(r.id));
        const unreadMap = await getUnreadCountsMapModel(conversationIds, userId);

        const otherIds = rows.map((r) =>
            Number(r.buyer_id) === Number(userId) ? Number(r.seller_id) : Number(r.buyer_id)
        );
        const blockRows = await getBlockRelationsModel(userId, otherIds);
        const blockedByMe = new Set();
        const blockedMe = new Set();
        for (const row of blockRows) {
            if (Number(row.blocker_id) === Number(userId)) {
                blockedByMe.add(Number(row.blocked_id));
            } else {
                blockedMe.add(Number(row.blocker_id));
            }
        }

        const conversations = rows.map((row) => {
            const isBuyer = Number(row.buyer_id) === Number(userId);
            const otherId = isBuyer ? Number(row.seller_id) : Number(row.buyer_id);
            return formatConversationRow(row, userId, {
                unreadCount: unreadMap[Number(row.id)] || 0,
                isBlockedByMe: blockedByMe.has(otherId),
                isBlockedByOther: blockedMe.has(otherId),
            });
        });

        const counts = await getConversationSummaryCountsModel(userId);
        return { conversations, pagination, counts };
    }

    async getConversation(userId, conversationId) {
        await this.touchActivity(userId);

        const row = await getConversationDetailRowModel(conversationId);
        if (!row) {
            throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
        }

        const isBuyer = Number(row.buyer_id) === Number(userId);
        const isSeller = Number(row.seller_id) === Number(userId);
        if (!isBuyer && !isSeller) {
            throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
        }

        const deletedAt = isBuyer ? row.buyer_deleted_at : row.seller_deleted_at;
        if (deletedAt) {
            throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
        }

        const otherId = isBuyer ? Number(row.seller_id) : Number(row.buyer_id);
        const unreadMap = await getUnreadCountsMapModel([Number(row.id)], userId);
        const block = await getBlockStatusModel(userId, otherId);

        const conversation = formatConversationRow(row, userId, {
            unreadCount: unreadMap[Number(row.id)] || 0,
            isBlockedByMe: block.is_blocked_by_me,
            isBlockedByOther: block.is_blocked_by_other,
        });

        const deal = conversation.deal;
        const canReview = Boolean(isBuyer && deal && deal.status === 'marked_sold' && !deal.has_review);

        conversation.permissions = {
            can_send_message: conversation.can_send_message,
            can_mark_sold: Boolean(isSeller && (!deal || deal.status === 'declined')),
            can_review: canReview,
            can_decline: canReview,
            can_dismiss_review: Boolean(canReview && !deal.review_dismissed),
            can_block: !block.is_blocked_by_me,
            can_unblock: block.is_blocked_by_me,
        };

        return conversation;
    }

    async startConversation(userId, payload) {
        await this.touchActivity(userId);

        const listing = await findListingForConversationModel(payload.listing_id);
        if (!listing) {
            throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing does not exist');
        }

        // Only active listings can start/restore a conversation
        if (listing.status !== 'active') {
            if (listing.status === 'sold') {
                throw new AppError(409, 'LISTING_SOLD', 'This item is already sold');
            }
            throw new AppError(409, 'LISTING_UNAVAILABLE', 'This listing is no longer available');
        }

        const sellerId = Number(listing.user_id);
        const seller = await findUserBasicModel(sellerId);
        if (!seller || seller.status !== 'active') {
            throw new AppError(403, 'SELLER_UNAVAILABLE', 'This seller is currently unavailable');
        }
        await this.assertActiveUser(userId);

        let buyerId;

        if (Number(userId) === sellerId) {
            if (!payload.buyer_id) {
                throw new AppError(
                    400,
                    'BUYER_REQUIRED',
                    'buyer_id is required when the seller starts a conversation'
                );
            }
            if (Number(payload.buyer_id) === sellerId) {
                throw new AppError(400, 'INVALID_BUYER', 'You cannot start a conversation with yourself');
            }
            const buyer = await findUserBasicModel(payload.buyer_id);
            if (!buyer) {
                throw new AppError(404, 'USER_NOT_FOUND', 'Buyer does not exist');
            }
            if (buyer.status !== 'active') {
                throw new AppError(403, 'BUYER_UNAVAILABLE', 'This buyer is currently unavailable');
            }
            buyerId = Number(payload.buyer_id);

            // Sellers cannot cold-message strangers. They can only open/restore a chat
            // for a buyer who already contacted them about this listing (i.e. an existing
            // conversation/enquiry exists). Buyers are the only side that can start new chats.
            const existingEnquiry = await findConversationBetweenModel(
                payload.listing_id,
                buyerId,
                sellerId
            );
            if (!existingEnquiry) {
                throw new AppError(
                    403,
                    'BUYER_NOT_CONTACTED',
                    'You can only start a conversation with a buyer who has already contacted you about this listing'
                );
            }
        } else {
            buyerId = Number(userId);
        }

        const block = await getBlockStatusModel(buyerId, sellerId);
        if (block.is_blocked_by_me || block.is_blocked_by_other) {
            throw new AppError(
                403,
                'USER_BLOCKED',
                "You can't start a conversation because one of you has blocked the other"
            );
        }

        let conversation = await findConversationBetweenModel(
            payload.listing_id,
            buyerId,
            sellerId
        );
        const created = !conversation;

        if (conversation) {
            await restoreConversationForUserModel(conversation.id, userId);
        } else {
            try {
                const conversationId = await createConversationModel({
                    listingId: payload.listing_id,
                    buyerId,
                    sellerId,
                });
                conversation = await getConversationRawByIdModel(conversationId);
            } catch (err) {
                // Handle concurrent start requests gracefully
                if (err?.code === 'ER_DUP_ENTRY') {
                    conversation = await findConversationBetweenModel(
                        payload.listing_id,
                        buyerId,
                        sellerId
                    );
                    if (conversation) {
                        await restoreConversationForUserModel(conversation.id, userId);
                    }
                } else {
                    throw err;
                }
            }
        }

        if (payload.text && conversation) {
            await this.sendMessage(userId, conversation.id, {
                text: payload.text,
            });
        } else if (conversation) {
            // Notify the other participant so the new chat appears in their list instantly
            emitToUsers(this._participantIds(conversation), 'conversation:new', {
                conversation_id: Number(conversation.id),
                created_by: Number(userId),
            });
        }

        const detail = await this.getConversation(userId, conversation.id);
        return { conversation: detail, created };
    }

    async listMessages(userId, conversationId, query = {}) {
        await this.touchActivity(userId);
        const access = await this.assertConversationAccess(conversationId, userId);

        // For a user who deleted/cleared the chat, only show messages newer than
        // the last message id that was visible when they cleared it.
        const clearedAfterId = Number(
            access.isBuyer
                ? access.conversation.buyer_cleared_message_id
                : access.conversation.seller_cleared_message_id
        );

        const { rows, hasMore } = await listMessagesModel(conversationId, {
            limit: query.limit || 50,
            beforeId: query.before_id || null,
            clearedAfterId,
        });

        // Model returns newest-first for cursor pagination; clients get chronological order.
        const messages = rows
            .slice()
            .reverse()
            .map((row) => formatMessage(row, userId));

        const lastReadMessageId = await markConversationReadModel(conversationId, userId);
        this._emitReadReceipt(access.conversation, userId, lastReadMessageId);

        return {
            messages,
            has_more: hasMore,
            next_before_id: hasMore && messages.length ? messages[0].id : null,
            last_read_message_id: lastReadMessageId,
            unread_count: 0,
        };
    }

    async markRead(userId, conversationId) {
        await this.touchActivity(userId);
        const access = await this.assertConversationAccess(conversationId, userId);

        const lastReadMessageId = await markConversationReadModel(conversationId, userId);
        this._emitReadReceipt(access.conversation, userId, lastReadMessageId);

        return {
            conversation_id: Number(conversationId),
            last_read_message_id: lastReadMessageId,
            unread_count: 0,
        };
    }

    async sendMessage(userId, conversationId, payload = {}) {
        await this.assertActiveUser(userId);
        await this.touchActivity(userId);

        const access = await this.assertConversationAccess(conversationId, userId);
        await this.assertNotBlocked(userId, access.otherUserId);

        // Text-only endpoint. `type` / `image_url` from the client are ignored on purpose:
        // images must be uploaded through sendImageMessage (POST /messages/image) so users
        // cannot inject arbitrary external URLs or reference other people's files.
        const text = typeof payload.text === 'string' ? payload.text.trim() : null;

        if (!text) {
            throw new AppError(
                400,
                'MESSAGE_REQUIRED',
                'Message text is required (send images via POST /conversations/:id/messages/image)'
            );
        }
        if (text.length > MESSAGE_MAX_LENGTH) {
            throw new AppError(
                400,
                'VALIDATION_ERROR',
                `Message must not exceed ${MESSAGE_MAX_LENGTH} characters`
            );
        }

        assertMessageRateLimit(userId);

        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();
            const row = await insertMessageModel(connection, {
                conversationId: Number(conversationId),
                senderId: Number(userId),
                type: 'text',
                body: text,
                imageUrl: null,
                metadata: null,
                actorId: Number(userId),
            });
            await connection.commit();
            const message = formatMessage(row, userId);
            this._emitMessageCreated(access.conversation, message);
            return message;
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

    async sendImageMessage(userId, conversationId, file) {
        await this.assertActiveUser(userId);
        await this.touchActivity(userId);

        const access = await this.assertConversationAccess(conversationId, userId);
        await this.assertNotBlocked(userId, access.otherUserId);

        if (!file?.buffer) {
            throw new AppError(400, 'FILE_REQUIRED', 'Image file is required');
        }

        assertMessageRateLimit(userId);

        const uploadDir = path.join(process.cwd(), 'uploads', 'messages');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        const randomSuffix = crypto.randomBytes(6).toString('hex');
        const fileName = `message-conv${conversationId}-u${userId}-${Date.now()}-${randomSuffix}.webp`;
        const filePath = path.join(uploadDir, fileName);

        await sharp(file.buffer)
            .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 80 })
            .toFile(filePath);

        const imageUrl = `/uploads/messages/${fileName}`;

        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();
            const row = await insertMessageModel(connection, {
                conversationId: Number(conversationId),
                senderId: Number(userId),
                type: 'image',
                body: null,
                imageUrl,
                metadata: null,
                actorId: Number(userId),
            });
            await connection.commit();
            const message = formatMessage(row, userId);
            this._emitMessageCreated(access.conversation, message);
            return message;
        } catch (err) {
            await connection.rollback();
            fs.promises.unlink(filePath).catch(() => {});
            throw err;
        } finally {
            connection.release();
        }
    }

    async deleteConversation(userId, conversationId) {
        await this.touchActivity(userId);
        await this.assertConversationAccess(conversationId, userId, { allowDeleted: true });

        await deleteConversationForUserModel(conversationId, userId);
        emitToUser(userId, 'conversation:deleted', { conversation_id: Number(conversationId) });
        return { id: Number(conversationId), deleted: true };
    }

    async blockUser(userId, targetUserId) {
        await this.touchActivity(userId);

        if (Number(userId) === Number(targetUserId)) {
            throw new AppError(400, 'CANNOT_BLOCK_SELF', 'You cannot block yourself');
        }

        const target = await findUserBasicModel(targetUserId);
        if (!target) {
            throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        await blockUserModel(userId, targetUserId);
        await this._emitBlockChange(userId, targetUserId, true);
        return { user_id: Number(targetUserId), blocked: true };
    }

    async unblockUser(userId, targetUserId) {
        await this.touchActivity(userId);
        await unblockUserModel(userId, targetUserId);
        await this._emitBlockChange(userId, targetUserId, false);
        return { user_id: Number(targetUserId), blocked: false };
    }

    async _emitBlockChange(userId, targetUserId, isBlocked) {
        const payload = {
            user_id: Number(targetUserId),
            blocker_id: Number(userId),
            is_blocked: Boolean(isBlocked),
        };
        emitToUser(userId, 'user:blocked', payload);
        emitToUser(targetUserId, 'user:blocked', payload);
    }

    async listBlockedUsers(userId) {
        await this.touchActivity(userId);
        const rows = await listBlockedUsersModel(userId);
        return {
            blocked_users: rows.map((row) => ({
                user_id: Number(row.user_id),
                name: row.name,
                avatar_url: row.avatar_url,
                blocked_at: row.blocked_at,
            })),
        };
    }

    async blockConversationUser(userId, conversationId) {
        await this.touchActivity(userId);
        const access = await this.assertConversationAccess(conversationId, userId, {
            allowDeleted: true,
        });
        const result = await this.blockUser(userId, access.otherUserId);
        emitToUsers(this._participantIds(access.conversation), 'conversation:updated', {
            conversation_id: Number(conversationId),
            is_blocked: true,
        });
        return { conversation_id: Number(conversationId), ...result };
    }

    async unblockConversationUser(userId, conversationId) {
        await this.touchActivity(userId);
        const access = await this.assertConversationAccess(conversationId, userId, {
            allowDeleted: true,
        });
        const result = await this.unblockUser(userId, access.otherUserId);
        emitToUsers(this._participantIds(access.conversation), 'conversation:updated', {
            conversation_id: Number(conversationId),
            is_blocked: false,
        });
        return { conversation_id: Number(conversationId), ...result };
    }
}

export const messageService = new MessageService();
