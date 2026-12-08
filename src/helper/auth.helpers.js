import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

export const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
export const generateOtp = () => crypto.randomInt(10000, 100000).toString();
export const generateRefreshToken = () => crypto.randomBytes(48).toString('hex');
export const generateVerificationToken = () => crypto.randomBytes(32).toString('hex');
export const signAccessToken = (user, config) => jwt.sign(
    { sub: String(user.id), type: 'user', token_version: user.token_version ?? 1 },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.userAccessExpiresIn || '15m', issuer: 'sawi-api', audience: 'sawi-mobile' }
);

export const safeUser = (user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatar_url: user.avatar_url || null,
    auth_provider: user.auth_provider,
    status: user.status,
    profile_completed: Boolean(user.profile_completed_at)
});
