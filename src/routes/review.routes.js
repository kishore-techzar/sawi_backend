import { Router } from 'express';
import { z } from 'zod';
import { createDealController } from '../controllers/deal.controller.js';
import { authenticateUser } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.js';
import { pendingReviewsQuerySchema } from '../validators/deal.validator.js';

export default function reviewRoutes({ pool, config }) {
    const router = Router();
    const c = createDealController();
    const auth = authenticateUser({ pool, config });

    router.use(auth);

    router.get(
        '/pending',
        validate(z.object({ query: pendingReviewsQuerySchema })),
        c.pendingReviews
    );

    return router;
}
