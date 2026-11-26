import { Router } from 'express';
import { z } from 'zod';
import { createAuthController } from '../controllers/auth.controller.js';
import { authenticateUser } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.js';
import {
    registerSchema,
    loginSchema,
    forgotSchema,
    verifyOtpSchema,
    resetSchema,
    googleAuthSchema,
    sendRegisterOtpSchema,
    verifyRegisterOtpSchema,
    completeRegisterSchema,
} from '../validators/auth.validator.js';
import { authLimiter, otpLimiter } from '../middleware/rateLimiter.js';

const bodySchema = (schema) => z.object({ body: schema });

export default function userAuthRoutes({ pool, config }) {
    const router = Router();
    const c = createAuthController({ pool, config });
    const auth = authenticateUser({ pool, config });

    // router.post('/register', validate(bodySchema(registerSchema)), c.register);
    // router.post('/login', validate(bodySchema(loginSchema)), c.login);
    // router.post('/oauth/google', validate(bodySchema(googleAuthSchema)), c.googleAuth);
    // router.post('/refresh', c.refresh);
    // router.post('/logout', c.logout);
    // router.post('/forgot-password', validate(bodySchema(forgotSchema)), c.forgotPassword);
    // router.post('/verify-reset-otp', validate(bodySchema(verifyOtpSchema)), c.verifyOtp);
    // router.post('/reset-password', validate(bodySchema(resetSchema)), c.resetPassword);
    // router.get('/me', auth, c.me);

    // router.post('/register/send-otp', validate(sendRegisterOtpSchema), c.sendRegisterOtp);
    // router.post('/register/verify-otp', validate(verifyRegisterOtpSchema), c.verifyRegisterOtp);
    // router.post('/register/complete', validate(completeRegisterSchema), c.completeRegister);

    router.post('/register', authLimiter, validate(bodySchema(registerSchema)), c.register);
    router.post('/login', authLimiter, validate(bodySchema(loginSchema)), c.login);
    router.post('/oauth/google', authLimiter, validate(bodySchema(googleAuthSchema)), c.googleAuth);
    router.post('/refresh', c.refresh);
    router.post('/logout', c.logout);
    router.post('/forgot-password', otpLimiter, validate(bodySchema(forgotSchema)), c.forgotPassword);
    router.post('/verify-reset-otp', authLimiter, validate(bodySchema(verifyOtpSchema)), c.verifyOtp);
    router.post('/reset-password', authLimiter, validate(bodySchema(resetSchema)), c.resetPassword);
    router.get('/me', auth, c.me);

    router.post('/register/send-otp', otpLimiter, validate(sendRegisterOtpSchema), c.sendRegisterOtp);
    router.post('/register/verify-otp', authLimiter, validate(verifyRegisterOtpSchema), c.verifyRegisterOtp);
    router.post('/register/complete', authLimiter, validate(completeRegisterSchema), c.completeRegister);

    return router;
}