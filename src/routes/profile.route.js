import { Router } from 'express';
import { createProfileController } from '../controllers/profile.controller.js';
import { authenticateUser } from '../middleware/auth.middleware.js';
import { uploadAvatar } from '../middleware/upload.middleware.js';
import {
    createProfileSchema,
    updateProfileSchema,
} from '../validators/profile.validator.js';

const validate = (schema) => (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
        return next(
            Object.assign(new Error('Validation failed'), {
                statusCode: 422,
                details: result.error.flatten(),
            })
        );
    }
    req.body = result.data;
    next();
};

export default function profileRoutes({ pool, config }) {
    const router = Router();
    const c = createProfileController();
    const auth = authenticateUser({ pool, config });

    // All endpoints here require user authentication
    router.use(auth);

    // 1. Upload Avatar
    router.post('/avatar', uploadAvatar, c.uploadAvatar);

    // 2. Profile endpoints
    router.get('/profile', c.getProfile);
    router.get('/', c.getProfile);
    router.post('/profile', validate(createProfileSchema), c.createProfile);
    router.patch('/profile', validate(updateProfileSchema), c.updateProfile);

    return router;
}