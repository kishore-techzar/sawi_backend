import { Router } from 'express';
import { z } from 'zod';
import { createProfileController } from '../controllers/profile.controller.js';
import { authenticateUser } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.js';

const userProfileParamsSchema = z.object({
    params: z.object({
        id: z.coerce.number().int().positive('User id must be a positive integer'),
    }),
});

export default function publicUserRoutes({ pool, config }) {
    const router = Router();
    const c = createProfileController();
    const auth = authenticateUser({ pool, config });

    router.use(auth);

    router.get('/:id/profile', validate(userProfileParamsSchema), c.getPublicProfile);

    return router;
}
