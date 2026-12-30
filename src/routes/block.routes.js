import { Router } from 'express';
import { z } from 'zod';
import { createMessageController } from '../controllers/message.controller.js';
import { authenticateUser } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.js';
import { blockUserSchema } from '../validators/message.validator.js';

const unblockParamsSchema = z.object({
    params: z.object({
        userId: z.coerce.number().int().positive('User id must be a positive integer'),
    }),
});

export default function blockRoutes({ pool, config }) {
    const router = Router();
    const c = createMessageController();
    const auth = authenticateUser({ pool, config });

    router.use(auth);

    router.get('/', c.listBlocks);
    router.post('/', validate(z.object({ body: blockUserSchema })), c.blockUser);
    router.delete('/:userId', validate(unblockParamsSchema), c.unblockUser);

    return router;
}
