import bcrypt from 'bcrypt';
import { AuthModel } from '../models/auth.model.js';
import { generateOtp, generateRefreshToken, sha256, signAccessToken, safeUser } from '../helper/auth.helpers.js';
import { sendPasswordResetOtp } from '../services/email.service.js';
import { AppError } from '../utils/AppError.js';

import { OAuth2Client } from 'google-auth-library';
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

export class AuthService {
    constructor({ pool, config }) { this.pool = pool; this.model = new AuthModel(pool); this.config = config; }

    async issueTokens(user, rememberMe = false) {
        const accessToken = signAccessToken(user, this.config);
        const refreshToken = generateRefreshToken();
        const days = rememberMe ? 30 : 7;
        const expiresAt = new Date(Date.now() + days * 86400000);
        await this.model.saveRefreshToken(user.id, sha256(refreshToken), expiresAt);
        return { accessToken, refreshToken, tokenType: 'Bearer', expiresIn: this.config.jwt.accessExpiresIn || '2h' };
    }

    // Register with OTP
    async sendRegisterOtp(email) {
        if (await this.model.findByEmail(email)) {
            throw new AppError(409, 'EMAIL_EXISTS', 'Email is already registered');
        }
        const otp = generateOtp();
        await this.model.createRegistrationOtp(email, sha256(otp), new Date(Date.now() + 5 * 60000));
        try {
            await sendPasswordResetOtp(email, otp);
        } catch (err) {
            const active = await this.model.findActiveRegistrationOtp(email);
            if (active) await this.model.consumeRegistrationOtp(active.id);
            throw new AppError(503, 'EMAIL_SEND_FAILED', 'Unable to send verification email. Please try again later.');
        }
        return { email, message: 'Verification code sent to your email.' };
    }

    async verifyRegisterOtp(email, otp) {
        if (await this.model.findByEmail(email)) {
            throw new AppError(409, 'EMAIL_EXISTS', 'Email is already registered');
        }
        const record = await this.model.findActiveRegistrationOtp(email);
        if (!record || record.attempts >= 5) {
            throw new AppError(400, 'INVALID_OTP', 'Invalid or expired verification code');
        }
        if (sha256(otp) !== record.otp_hash) {
            await this.model.incrementRegistrationOtpAttempts(record.id);
            throw new AppError(400, 'INVALID_OTP', 'Invalid or expired verification code');
        }
        await this.model.markRegistrationOtpVerified(record.id);
        return { verified: true, email, message: 'Email verified. Complete your profile details.' };
    }

    async completeRegister({ email, otp, name, phone, password }) {
        if (await this.model.findByEmail(email)) {
            throw new AppError(409, 'EMAIL_EXISTS', 'Email is already registered');
        }
        const record = await this.model.findActiveRegistrationOtp(email);
        if (!record || record.attempts >= 5 || sha256(otp) !== record.otp_hash) {
            if (record) await this.model.incrementRegistrationOtpAttempts(record.id);
            throw new AppError(400, 'INVALID_OTP', 'Invalid or expired verification code');
        }

        const passwordHash = await bcrypt.hash(password, 12);
        const resolvedName = name || email.split('@')[0];

        try {
            const user = await this.model.createUser({
                name: resolvedName,
                email,
                phone,
                passwordHash
            });
            await this.model.markEmailVerified(user.id);
            await this.model.consumeRegistrationOtp(record.id);
            const freshUser = await this.model.findById(user.id);
            const tokens = await this.issueTokens(freshUser, false);
            return { user: safeUser(freshUser), ...tokens };
        } catch (err) {
            if (err.code === 'ER_DUP_ENTRY') {
                throw new AppError(409, 'DUPLICATE_ENTRY', 'Email or phone number is already registered');
            }
            throw err;
        }
    }

    // without direct OTP

    async register(data) {
        if (await this.model.findByEmail(data.email)) throw new AppError(409, 'EMAIL_EXISTS', 'Email is already registered');
        const passwordHash = await bcrypt.hash(data.password, 12);
        try {
            const user = await this.model.createUser({ ...data, passwordHash });
            const tokens = await this.issueTokens(user, false);
            return { user: safeUser(user), ...tokens };
        } catch (err) {
            if (err.code === 'ER_DUP_ENTRY') throw new AppError(409, 'DUPLICATE_ENTRY', 'Email or phone number is already registered');
            throw err;
        }
    }

    async login({ email, password, rememberMe }) {
        const user = await this.model.findByEmail(email);
        // Same response for unknown email and wrong password.
        if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash)))
            throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
        if (user.status !== 'active') throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'This account is not available');
        await this.model.updateLastLogin(user.id);
        return { user: safeUser(user), ...(await this.issueTokens(user, rememberMe)) };
    }

    async loginWithGoogle({ idToken, rememberMe = true }) {
        let payload;
        try {
            const ticket = await googleClient.verifyIdToken({
                idToken,
                audience: process.env.GOOGLE_CLIENT_ID
            });
            payload = ticket.getPayload();
        } catch {
            throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Invalid or expired Google token');
        }

        if (!payload?.sub || !payload?.email || !payload?.email_verified) {
            throw new AppError(401, 'GOOGLE_EMAIL_UNVERIFIED', 'Google account email is not verified');
        }

        const email = payload.email.toLowerCase();
        const providerId = payload.sub;
        const avatarUrl = payload.picture || null;

        // 1. Existing Google user
        let user = await this.model.findByProvider('google', providerId);

        // 2. Existing local email account -> link Google ID & avatar
        if (!user) {
            const existingByEmail = await this.model.findByEmail(email);
            if (existingByEmail) {
                user = await this.model.linkOAuthProvider(existingByEmail.id, providerId, avatarUrl);
            }
        }

        // 3. Brand new user -> create account
        if (!user) {
            user = await this.model.createOAuthUser({
                name: payload.name || email.split('@')[0],
                email,
                authProvider: 'google',
                providerId,
                avatarUrl
            });
        }

        if (user.status !== 'active') {
            throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'This account is not available');
        }

        await this.model.updateLastLogin(user.id);
        return { user: safeUser(user), ...(await this.issueTokens(user, rememberMe)) };
    }

    async refresh(rawToken) {
        if (!rawToken) throw new AppError(401, 'REFRESH_TOKEN_REQUIRED', 'Refresh token is required');
        const hash = sha256(rawToken);
        const session = await this.model.findRefreshToken(hash);
        if (!session) throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
        await this.model.revokeRefreshToken(hash);
        const user = await this.model.findById(session.user_id);
        if (!user || user.status !== 'active') throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'Account is not available');
        return { user: safeUser(user), ...(await this.issueTokens(user, false)) };
    }

    async logout(rawToken) {
        if (rawToken) await this.model.revokeRefreshToken(sha256(rawToken));
        return { message: 'Logged out successfully' };
    }

    async forgotPassword(email) {
        const user = await this.model.findByEmail(email);
        // Avoid account enumeration: return success even when email is unknown.
        if (!user || user.status !== 'active') return { message: 'If the account exists, a verification code has been sent.' };
        const otp = generateOtp();
        await this.model.createOtp(user.id, sha256(otp), new Date(Date.now() + 5 * 60000));
        try {
            await sendPasswordResetOtp(user.email, otp);
        } catch (err) {
            const active = await this.model.findActiveOtp(user.id);
            if (active) await this.model.consumeOtp(active.id);
            throw new AppError(
                503,
                'EMAIL_SEND_FAILED',
                'Unable to send verification email. Please try again later.'
            );
        }
        return { message: 'If the account exists, a verification code has been sent.' };
    }

    async verifyOtp(email, otp) {
        const user = await this.model.findByEmail(email);
        if (!user) throw new AppError(400, 'INVALID_OTP', 'Invalid or expired verification code');

        const record = await this.model.findActiveOtp(user.id);
        if (!record || record.attempts >= 5) throw new AppError(400, 'INVALID_OTP', 'Invalid or expired verification code');

        if (sha256(otp) !== record.otp_hash) {
            await this.model.incrementOtpAttempts(record.id);
            throw new AppError(400, 'INVALID_OTP', 'Invalid or expired verification code');

        }
        // OTP is checked here for the UI step; reset endpoint verifies it again before changing password.
        return { verified: true, message: 'Code verified. You can reset your password.' };
    }

    async resetPassword({ email, otp, newPassword }) {
        const user = await this.model.findByEmail(email);
        if (!user) throw new AppError(400, 'INVALID_OTP', 'Invalid or expired verification code');

        const record = await this.model.findActiveOtp(user.id);
        if (!record || record.attempts >= 5 || sha256(otp) !== record.otp_hash) {
            if (record) await this.model.incrementOtpAttempts(record.id);
            throw new AppError(400, 'INVALID_OTP', 'Invalid or expired verification code');

        }
        const hash = await bcrypt.hash(newPassword, 12);
        await this.model.consumeOtp(record.id);
        await this.model.updatePassword(user.id, hash);
        return { message: 'Password reset successfully. Please log in again.' };
    }

    async me(userId) {
        const user = await this.model.findById(userId);
        if (!user || user.status !== 'active') throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        return safeUser(user);
    }
}
