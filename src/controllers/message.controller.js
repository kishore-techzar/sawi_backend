import { sendSuccess } from '../utils/response.js';
import { messageService } from '../services/message.service.js';

export const createMessageController = () => {
    return {
        /**
         * GET /api/v1/conversations/quick-replies
         */
        getQuickReplies: async (req, res, next) => {
            try {
                const lang = req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en';
                const quickReplies = messageService.getQuickReplies(lang);
                return sendSuccess(res, { quick_replies: quickReplies }, 'Quick replies retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/conversations/unread-count
         */
        getUnreadCounts: async (req, res, next) => {
            try {
                const counts = await messageService.getUnreadCounts(req.user.id);
                return sendSuccess(res, { counts }, 'Unread counts retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/conversations?tab=all|buying|selling&search=&page=&limit=
         */
        listConversations: async (req, res, next) => {
            try {
                const data = await messageService.listConversations(req.user.id, req.query);
                return sendSuccess(res, data, 'Conversations retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/conversations
         * Body: { listing_id, buyer_id?, text? }
         */
        startConversation: async (req, res, next) => {
            try {
                const { conversation, created } = await messageService.startConversation(
                    req.user.id,
                    req.body
                );
                return sendSuccess(
                    res,
                    conversation,
                    created ? 'Conversation started successfully' : 'Conversation retrieved successfully',
                    created ? 201 : 200
                );
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/conversations/:id
         */
        getConversation: async (req, res, next) => {
            try {
                const data = await messageService.getConversation(req.user.id, req.params.id);
                return sendSuccess(res, data, 'Conversation retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/conversations/:id/messages?limit=&before_id=
         * Also marks the conversation as read.
         */
        listMessages: async (req, res, next) => {
            try {
                const data = await messageService.listMessages(req.user.id, req.params.id, req.query);
                return sendSuccess(res, data, 'Messages retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/conversations/:id/messages
         * Body: { text } or { type: 'image', image_url }
         */
        sendMessage: async (req, res, next) => {
            try {
                const data = await messageService.sendMessage(req.user.id, req.params.id, req.body);
                return sendSuccess(res, data, 'Message sent successfully', 201);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/conversations/:id/messages/image
         * Multipart field: image (or file)
         */
        sendImageMessage: async (req, res, next) => {
            try {
                const data = await messageService.sendImageMessage(req.user.id, req.params.id, req.file);
                return sendSuccess(res, data, 'Image message sent successfully', 201);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/conversations/:id/read
         */
        markRead: async (req, res, next) => {
            try {
                const data = await messageService.markRead(req.user.id, req.params.id);
                return sendSuccess(res, data, 'Conversation marked as read', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * DELETE /api/v1/conversations/:id
         * Deletes/hides the chat for the current user only.
         */
        deleteConversation: async (req, res, next) => {
            try {
                const data = await messageService.deleteConversation(req.user.id, req.params.id);
                return sendSuccess(res, data, 'Conversation deleted successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /* --------------------------------- Blocks -------------------------------- */

        listBlocks: async (req, res, next) => {
            try {
                const data = await messageService.listBlockedUsers(req.user.id);
                return sendSuccess(res, data, 'Blocked users retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        blockUser: async (req, res, next) => {
            try {
                const data = await messageService.blockUser(req.user.id, req.body.user_id);
                return sendSuccess(res, data, 'User blocked successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        unblockUser: async (req, res, next) => {
            try {
                const data = await messageService.unblockUser(req.user.id, req.params.userId);
                return sendSuccess(res, data, 'User unblocked successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        blockConversationUser: async (req, res, next) => {
            try {
                const data = await messageService.blockConversationUser(req.user.id, req.params.id);
                return sendSuccess(res, data, 'User blocked successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        unblockConversationUser: async (req, res, next) => {
            try {
                const data = await messageService.unblockConversationUser(req.user.id, req.params.id);
                return sendSuccess(res, data, 'User unblocked successfully', 200);
            } catch (err) {
                next(err);
            }
        },
    };
};
