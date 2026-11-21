import { AuthService } from '../services/auth.service.js';

export const createAuthController = ({ pool, config }) => {
    const service = new AuthService({ pool, config });
    const wrap = (fn) => async (req, res, next) => {
        try {
            const data = await fn(req);
            res.status(200).json({ success: true, data });
        } catch (err) { next(err); }
    };
    return {
        register: wrap(req => service.register(req.body)),
        login: wrap(req => service.login(req.body)),
        googleAuth: wrap(req => service.loginWithGoogle(req.body)),
        refresh: wrap(req => service.refresh(req.body.refreshToken)),
        logout: wrap(req => service.logout(req.body.refreshToken)),
        forgotPassword: wrap(req => service.forgotPassword(req.body.email)),
        verifyOtp: wrap(req => service.verifyOtp(req.body.email, req.body.otp)),
        resetPassword: wrap(req => service.resetPassword(req.body)),
        me: wrap(req => service.me(req.user.id)),

        // register with OTP
        sendRegisterOtp: wrap(req => service.sendRegisterOtp(req.body.email)),
        verifyRegisterOtp: wrap(req => service.verifyRegisterOtp(req.body.email, req.body.otp)),
        completeRegister: wrap(req => service.completeRegister(req.body)),
    };
};
