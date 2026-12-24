import bcrypt from 'bcrypt';
import { AuthModel } from '../models/auth.model.js';
import { generateOtp, generateRefreshToken, generateVerificationToken, sha256, signAccessToken, safeUser } from '../helper/auth.helpers.js';
import { sendOtpEmail } from '../services/email.service.js';
import { AppError } from '../utils/AppError.js';

import { OAuth2Client } from 'google-auth-library';
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const APPEAL_STATUS_MESSAGES = {
    open: 'Your reinstatement request is pending review.',
    in_progress: 'Your reinstatement request is currently in progress.',
    resolved: 'Your appeal has been reviewed and is awaiting final closure.',
};

const assertAccountActive = (user, ticket = null) => {
    if (user.status === 'suspended') {
        let message = user.suspension_reason
            ? `Your account is suspended. Reason: ${user.suspension_reason}`
            : 'Your account is suspended. Please contact support.';

        if (ticket?.status && APPEAL_STATUS_MESSAGES[ticket.status]) {
            message = `${message} ${APPEAL_STATUS_MESSAGES[ticket.status]}`;
        } else if (ticket?.status === 'closed' && ticket?.decision === 'kept_suspended') {
            message = `${message} Your reinstatement request was reviewed and the account remains suspended.`;
        }

        const details = ticket
            ? {
                  appeal_status: ticket.status,
                  appeal_decision: ticket.decision || null,
                  ticket_reference: ticket.ticket_reference,
              }
            : undefined;

        throw new AppError(403, 'ACCOUNT_SUSPENDED', message, details);
    }

    if (user.status !== 'active') {
        throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'This account is not available');
    }
};

export class AuthService {
    constructor({ pool, config }) { this.pool = pool; this.model = new AuthModel(pool); this.config = config; }

    async issueTokens(user, rememberMe = false) {
        const accessToken = signAccessToken(user, this.config);

        const refreshToken = generateRefreshToken();

        const days = rememberMe
            ? this.config.jwt.userRememberMeExpiresDays
            : this.config.jwt.userRefreshExpiresDays;

        await this.model.saveRefreshToken(
            user.id,
            sha256(refreshToken),
            days
        );

        return {
            accessToken,
            refreshToken,
            tokenType: 'Bearer',
            expiresIn: this.config.jwt.userAccessExpiresIn || '15m'
        };
    }

    // Register with OTP
    async sendRegisterOtp(email) {
        if (await this.model.findByEmail(email)) {
            throw new AppError(409, 'EMAIL_EXISTS', 'Email is already registered');
        }
        const otp = generateOtp();
        await this.model.createRegistrationOtp(email, sha256(otp), 5);
        try {
            await sendOtpEmail(email, otp, 'register');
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

        // Mark OTP as verified and consumed
        await this.model.markRegistrationOtpVerified(record.id);
        await this.model.consumeRegistrationOtp(record.id);

        // Generate a secure, one-time 10-minute registration handoff token
        const registrationToken = generateVerificationToken();
        const tokenHash = sha256(registrationToken);
        const expiresInSeconds = 600; // 10 minutes

        await this.model.createRegistrationVerification(email, tokenHash, 10);

        return {
            registrationToken,
            expiresIn: expiresInSeconds
        };
    }

    async completeRegister({ registrationToken, name, phone, password }) {
        if (!registrationToken) {
            throw new AppError(400, 'TOKEN_REQUIRED', 'Registration token is required');
        }

        const tokenHash = sha256(registrationToken);
        const passwordHash = await bcrypt.hash(password, 12);

        try {
            const result = await this.model.registerWithVerifiedToken({
                tokenHash,
                name: name || null,
                phone,
                passwordHash
            });

            if (result.error) {
                if (result.error === 'EMAIL_EXISTS') {
                    throw new AppError(409, 'EMAIL_EXISTS', result.message);
                }
                throw new AppError(400, result.error, result.message);
            }

            const freshUser = result.user;
            const tokens = await this.issueTokens(freshUser, false);
            return { user: safeUser(freshUser), ...tokens };
        } catch (err) {
            if (err.code === 'ER_DUP_ENTRY') {
                throw new AppError(409, 'DUPLICATE_ENTRY', 'Email or phone number is already registered');
            }
            throw err;
        }
    }

    async login({ email, password, rememberMe }) {
       const user = await this.model.findByEmail(email);
if (!user) {
    throw new AppError(404, 'ACCOUNT_NOT_FOUND', 'No account found with this email. Please sign up.');
}

        if (user.auth_provider === 'google' || !user.password_hash) {
            throw new AppError(
                400,
                'USE_GOOGLE_SIGN_IN',
                'You are signed in with Google. Please continue with Google.'
            );
        }

        if (!(await bcrypt.compare(password, user.password_hash))) {
            throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
        }

        const ticket = user.status === 'suspended'
            ? await this.model.findLatestSupportTicketStatus(user.id)
            : null;
        assertAccountActive(user, ticket);

        if (user.status !== 'active') {
            throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'This account is not available');
        }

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
        } catch (err) {
            console.error('Google token verification failed:', err.message);
            throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Invalid or expired Google token');
        }

        if (!payload?.sub || !payload?.email || !payload?.email_verified) {
            throw new AppError(401, 'GOOGLE_EMAIL_UNVERIFIED', 'Google account email is not verified');
        }

        const email = payload.email.toLowerCase();
        const providerId = payload.sub;
        const avatarUrl = payload.picture || null;

        let user = await this.model.findByProvider('google', providerId);

        if (!user) {
            const existingByEmail = await this.model.findByEmail(email);
            if (existingByEmail) {
                if (existingByEmail.auth_provider === 'local' || existingByEmail.password_hash) {
                    throw new AppError(409, 'ACCOUNT_CONFLICT', 'Account already exists. Please sign in with your password');
                }
                // If existing account was created via OAuth without a local password, link Google provider safely
                user = await this.model.linkOAuthProvider(
                    existingByEmail.id,
                    existingByEmail.auth_provider || 'google',
                    providerId,
                    avatarUrl
                );
            }
        }

        // 3. Brand new user -> create account with auth_provider = 'google', phone = NULL
        if (!user) {
            user = await this.model.createOAuthUser({
                name: payload.name || email.split('@')[0],
                email,
                authProvider: 'google',
                providerId,
                avatarUrl
            });
        }

        const ticket = user.status === 'suspended'
            ? await this.model.findLatestSupportTicketStatus(user.id)
            : null;
        assertAccountActive(user, ticket);

        await this.model.updateLastLogin(user.id);
        return { user: safeUser(user), ...(await this.issueTokens(user, rememberMe)) };
    }

    async refresh(rawToken) {
        if (!rawToken) throw new AppError(401, 'REFRESH_TOKEN_REQUIRED', 'Refresh token is required');
        const hash = sha256(rawToken);
        const session = await this.model.findRefreshToken(hash);

        // Token doesn't exist
        if (!session) {
            throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
        }

        // Token Reuse Detection: If token is already revoked, breach detected! Invalidate all sessions.
        if (session.revoked_at) {
            await this.model.revokeAllRefreshTokens(session.user_id);
            throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Security alert: Refresh token has already been used. Please log in again.');
        }

        // Expired token check (with UTC date comparison)
        const now = new Date();
        const expiresAt = new Date(session.expires_at);
        if (expiresAt <= now) {
            await this.model.revokeRefreshToken(hash);
            throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token has expired. Please log in again.');
        }

        const user = await this.model.findById(session.user_id);
        if (!user || user.status !== 'active') {
            throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'Account is not available');
        }

        // Token rotation: generate new refresh token ,atomically rotate and preserve the original session expiry
        const newRefreshToken = generateRefreshToken();

        const rotated = await this.model.rotateRefreshToken(
            hash,
            sha256(newRefreshToken),
            session.expires_at
        );

        if (!rotated) {
            throw new AppError(
                401,
                'INVALID_REFRESH_TOKEN',
                'Failed to rotate refresh token. Please log in again.'
            );
        }

        const accessToken = signAccessToken(user, this.config);

        return {
            user: safeUser(user),
            accessToken,
            refreshToken: newRefreshToken,
            tokenType: 'Bearer',
            expiresIn: this.config.jwt.userAccessExpiresIn || '15m'
        };
    }

    async logout(rawToken) {
        if (rawToken) await this.model.revokeRefreshToken(sha256(rawToken));
        return { message: 'Logged out successfully' };
    }

    async forgotPassword(email) {
        const user = await this.model.findByEmail(email);

        if (!user) {
            throw new AppError(404, 'EMAIL_NOT_FOUND', 'Email not found. Please sign up.');
        }

        if (user.auth_provider === 'google' || !user.password_hash) {
            throw new AppError(
                400,
                'USE_GOOGLE_SIGN_IN',
                'This account uses Google Sign-In. Please continue with Google.'
            );
        }

        if (user.status !== 'active') {
            throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'This account is not available.');
        }

        const otp = generateOtp();
        await this.model.createOtp(user.id, sha256(otp), 5);

        try {
            await sendOtpEmail(user.email, otp, 'reset');
        } catch (err) {
            const active = await this.model.findActiveOtp(user.id);
            if (active) await this.model.consumeOtp(active.id);
            throw new AppError(
                503,
                'EMAIL_SEND_FAILED',
                'Unable to send verification email. Please try again later.'
            );
        }

        return { message: 'Verification code has been sent to your email.' };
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

        // Consume password reset OTP immediately
        await this.model.consumeOtp(record.id);

        // Generate secure 10-minute password reset token
        const resetToken = generateVerificationToken();
        const tokenHash = sha256(resetToken);
        const expiresInSeconds = 600; // 10 minutes

        await this.model.createPasswordResetVerification(user.id, user.email, tokenHash, 10);

        return {
            resetToken,
            expiresIn: expiresInSeconds
        };
    }

    async resetPassword({ resetToken, newPassword }) {
        if (!resetToken) {
            throw new AppError(400, 'TOKEN_REQUIRED', 'Password reset token is required');
        }

        const tokenHash = sha256(resetToken);

        const verification = await this.model.findValidPasswordResetVerification(tokenHash);
        if (!verification) {
            throw new AppError(400, 'INVALID_RESET_TOKEN', 'Invalid or expired password reset token');
        }

        const user = await this.model.findByIdWithPassword(verification.user_id);
        if (!user || user.status !== 'active') {
            throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        if (user.password_hash && (await bcrypt.compare(newPassword, user.password_hash))) {
            throw new AppError(
                400,
                'SAME_PASSWORD',
                'New password must be different from your current password'
            );
        }

        const hash = await bcrypt.hash(newPassword, 12);

        const result = await this.model.resetPasswordWithVerifiedToken({
            tokenHash,
            passwordHash: hash,
        });

        if (result.error) {
            throw new AppError(400, result.error, result.message);
        }

        return { message: 'Password reset successfully. Please log in again.' };
    }

    async me(userId) {
        const user = await this.model.findById(userId);
        if (!user || user.status !== 'active') throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        return safeUser(user);
    }

    // user flow reinstate
    async requestReinstatement({ email, message }) {
        const user = await this.model.findByEmail(email);
        if (!user) {
            throw new AppError(404, 'USER_NOT_FOUND', 'No account found with this email');
        }

        if (user.status !== 'suspended') {
            throw new AppError(400, 'ACCOUNT_NOT_SUSPENDED', 'This account is not currently suspended');
        }

        const pending = await this.model.findPendingReinstateRequest(user.id);
        if (pending) {
            throw new AppError(
                409,
                'REQUEST_ALREADY_PENDING',
                'Your reinstatement request is already under review. Please allow 24–48 hours.'
            );
        }

        const { requestId, ticketId, ticketReference } = await this.model.createReinstateRequest({
            userId: user.id,
            email: user.email,
            message,
        });

        return {
            requestId,
            ticketId,
            ticketReference,
            estimatedReviewTime: '24–48 hours',
            message: 'Reinstatement request submitted. Our team will review it within 1–2 business days.',
        };
    }
}
