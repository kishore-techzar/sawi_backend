import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.js';
import { authenticateUser } from '../middleware/auth.middleware.js';
import { registerSchema, loginSchema, forgotSchema, verifyOtpSchema, resetSchema, googleAuthSchema, sendRegisterOtpSchema, verifyRegisterOtpSchema, completeRegisterSchema } from '../validators/auth.validator.js';

// Reuse your project's Zod validation middleware if it already exists.
const validate = schema => (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return next(Object.assign(new Error('Validation failed'), { statusCode: 422, details: result.error.flatten() }));
    req.body = result.data;
    next();
};

export default function userAuthRoutes({ pool, config }) {
    const router = Router();
    const c = createAuthController({ pool, config });
    const auth = authenticateUser({ pool, config });

    router.post('/register', validate(registerSchema), c.register);
    router.post('/login', validate(loginSchema), c.login);
    router.post('/oauth/google', validate(googleAuthSchema), c.googleAuth);
    router.post('/refresh', c.refresh);
    router.post('/logout', c.logout);
    router.post('/forgot-password', validate(forgotSchema), c.forgotPassword);
    router.post('/verify-reset-otp', validate(verifyOtpSchema), c.verifyOtp);
    router.post('/reset-password', validate(resetSchema), c.resetPassword);
    router.get('/me', auth, c.me);

    router.post('/register/send-otp', validate(sendRegisterOtpSchema), c.sendRegisterOtp);
    router.post('/register/verify-otp', validate(verifyRegisterOtpSchema), c.verifyRegisterOtp);
    router.post('/register/complete', validate(completeRegisterSchema), c.completeRegister);

    return router;
}
