import { Router } from 'express';
import { z } from 'zod';
import { createMessageController } from '../controllers/message.controller.js';
import { createDealController } from '../controllers/deal.controller.js';
import { authenticateUser } from '../middleware/auth.middleware.js';
import { uploadMessageImage } from '../middleware/upload.middleware.js';
import { validate } from '../middleware/validate.js';
import {
    conversationIdParamsSchema,
    conversationListQuerySchema,
    startConversationSchema,
    sendMessageSchema,
    messageListQuerySchema,
} from '../validators/message.validator.js';
import {
    markSoldSchema,
    declineDealSchema,
    reviewSchema,
} from '../validators/deal.validator.js';

const paramsOnly = z.object({ params: conversationIdParamsSchema });

export default function conversationRoutes({ pool, config }) {
    const router = Router();
    const c = createMessageController();
    const deal = createDealController();
    const auth = authenticateUser({ pool, config });

    router.use(auth);

    // Static paths first so they are not captured by /:id
    router.get('/quick-replies', c.getQuickReplies);
    router.get('/unread-count', c.getUnreadCounts);

    // Conversations
    router.get(
        '/',
        validate(z.object({ query: conversationListQuerySchema })),
        c.listConversations
    );
    router.post(
        '/',
        validate(z.object({ body: startConversationSchema })),
        c.startConversation
    );
    router.get('/:id', validate(paramsOnly), c.getConversation);
    router.delete('/:id', validate(paramsOnly), c.deleteConversation);

    // Messages
    router.get(
        '/:id/messages',
        validate(z.object({ params: conversationIdParamsSchema, query: messageListQuerySchema })),
        c.listMessages
    );
    router.post(
        '/:id/messages',
        validate(z.object({ params: conversationIdParamsSchema, body: sendMessageSchema })),
        c.sendMessage
    );
    router.post(
        '/:id/messages/image',
        uploadMessageImage,
        validate(paramsOnly),
        c.sendImageMessage
    );
    router.post('/:id/read', validate(paramsOnly), c.markRead);

    // Conversation-scoped block/unblock (matches conversation menu actions)
    router.post('/:id/block', validate(paramsOnly), c.blockConversationUser);
    router.delete('/:id/block', validate(paramsOnly), c.unblockConversationUser);

    // Deal & review flow
    router.get('/:id/deal', validate(paramsOnly), deal.getDeal);
    router.post(
        '/:id/deal/mark-sold',
        validate(z.object({ params: conversationIdParamsSchema, body: markSoldSchema })),
        deal.markSold
    );
    router.post(
        '/:id/deal/decline',
        validate(z.object({ params: conversationIdParamsSchema, body: declineDealSchema })),
        deal.declineDeal
    );
    router.post(
        '/:id/deal/review',
        validate(z.object({ params: conversationIdParamsSchema, body: reviewSchema })),
        deal.submitReview
    );
    router.post('/:id/deal/dismiss-review', validate(paramsOnly), deal.dismissReview);

    return router;
}
