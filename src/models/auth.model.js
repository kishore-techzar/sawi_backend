import { insertSupportTicketWithConnection } from './supportTicket.model.js';

export class AuthModel {
    constructor(pool) { this.pool = pool; }

    async createRegistrationOtp(email, otpHash, expiryMinutes = 5) {
        await this.pool.execute(
            `UPDATE user_registration_otps
             SET consumed_at = NOW()
             WHERE email = ? AND consumed_at IS NULL`,
            [email]
        );
        await this.pool.execute(
            `INSERT INTO user_registration_otps (email, otp_hash, expires_at)
             VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
            [email, otpHash, expiryMinutes]
        );
    }

    async findActiveRegistrationOtp(email) {
        const [rows] = await this.pool.execute(
            `SELECT id, otp_hash, attempts, verified_at
             FROM user_registration_otps
             WHERE email = ? AND consumed_at IS NULL AND expires_at > NOW()
             ORDER BY id DESC LIMIT 1`,
            [email]
        );
        return rows[0] || null;
    }

    async incrementRegistrationOtpAttempts(id) {
        await this.pool.execute(
            'UPDATE user_registration_otps SET attempts = attempts + 1 WHERE id = ?',
            [id]
        );
    }

    async markRegistrationOtpVerified(id) {
        await this.pool.execute(
            'UPDATE user_registration_otps SET verified_at = COALESCE(verified_at, NOW()) WHERE id = ?',
            [id]
        );
    }

    async consumeRegistrationOtp(id) {
        await this.pool.execute(
            'UPDATE user_registration_otps SET consumed_at = NOW() WHERE id = ?',
            [id]
        );
    }

    async markEmailVerified(userId) {
        await this.pool.execute(
            'UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = ?',
            [userId]
        );
    }

    async createUser({ name, email, phone, passwordHash, emailVerified = false }) {
        const [r] = await this.pool.execute(
            `INSERT INTO users (name, email, phone, password_hash, auth_provider, email_verified_at)
             VALUES (?, ?, ?, ?, 'local', ?)`,
            [name, email, phone, passwordHash, emailVerified ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null]
        );
        return this.findById(r.insertId);
    }

    async createRegistrationVerification(email, tokenHash, expiryMinutes = 10) {
        await this.pool.execute(
            `UPDATE registration_verifications
             SET consumed_at = NOW()
             WHERE email = ? AND consumed_at IS NULL`,
            [email]
        );
        await this.pool.execute(
            `INSERT INTO registration_verifications (email, token_hash, expires_at)
             VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
            [email, tokenHash, expiryMinutes]
        );
    }

    async registerWithVerifiedToken({ tokenHash, name, phone, passwordHash }) {
        const connection = await this.pool.getConnection();
        try {
            await connection.beginTransaction();

            // Lock the verification row to prevent concurrent reuse
            const [rows] = await connection.execute(
                `SELECT id, email, expires_at, consumed_at
                 FROM registration_verifications
                 WHERE token_hash = ?
                 FOR UPDATE`,
                [tokenHash]
            );

            const verification = rows[0];
            if (!verification) {
                await connection.rollback();
                return { error: 'INVALID_TOKEN', message: 'Invalid registration token' };
            }

            if (verification.consumed_at) {
                await connection.rollback();
                return { error: 'TOKEN_ALREADY_USED', message: 'Registration token has already been used' };
            }

            // Expiry check in UTC
            const [checkExpiry] = await connection.execute(
                `SELECT (NOW() > ?) AS is_expired`,
                [verification.expires_at]
            );
            if (checkExpiry[0]?.is_expired) {
                await connection.rollback();
                return { error: 'TOKEN_EXPIRED', message: 'Registration token has expired' };
            }

            // Check if user already registered in the meantime
            const [existing] = await connection.execute(
                'SELECT id FROM users WHERE email = ? LIMIT 1',
                [verification.email]
            );
            if (existing.length > 0) {
                await connection.rollback();
                return { error: 'EMAIL_EXISTS', message: 'Email is already registered' };
            }

            // If name is not provided, derive default from email prefix (e.g. john from john.doe@example.com)
            const resolvedName = (name && name.trim()) ? name.trim() : verification.email.split('@')[0];

            // Create user with email_verified_at = NOW()
            const [r] = await connection.execute(
                `INSERT INTO users (name, email, phone, password_hash, auth_provider, email_verified_at)
                 VALUES (?, ?, ?, ?, 'local', NOW())`,
                [resolvedName, verification.email, phone, passwordHash]
            );

            // Mark token as consumed atomically
            await connection.execute(
                'UPDATE registration_verifications SET consumed_at = NOW() WHERE id = ?',
                [verification.id]
            );

            await connection.commit();

            const [userRows] = await this.pool.execute(
                `SELECT id, name, email, phone, avatar_url, auth_provider, status, email_verified_at, created_at
                 FROM users WHERE id = ? LIMIT 1`,
                [r.insertId]
            );
            return { user: userRows[0] || null };
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

    async registerWithVerifiedOtp({ name, email, phone, passwordHash, otpId }) {
        const connection = await this.pool.getConnection();
        try {
            await connection.beginTransaction();

            const [r] = await connection.execute(
                `INSERT INTO users (name, email, phone, password_hash, auth_provider, email_verified_at)
                 VALUES (?, ?, ?, ?, 'local', NOW())`,
                [name, email, phone, passwordHash]
            );

            await connection.execute(
                'UPDATE user_registration_otps SET consumed_at = NOW() WHERE id = ?',
                [otpId]
            );

            await connection.commit();

            const [rows] = await this.pool.execute(
                `SELECT id, name, email, phone, avatar_url, auth_provider, status, email_verified_at, created_at
                 FROM users WHERE id = ? LIMIT 1`,
                [r.insertId]
            );
            return rows[0] || null;
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

    async findByEmail(email) {
        const [rows] = await this.pool.execute('SELECT * FROM users WHERE email = ? LIMIT 1', [email]);
        return rows[0] || null;
    }

    async findById(id) {
        const [rows] = await this.pool.execute(
            `SELECT id, name, email, phone, avatar_url, auth_provider, status, token_version, email_verified_at, profile_completed_at, created_at
             FROM users WHERE id = ? LIMIT 1`,
            [id]
        );
        return rows[0] || null;
    }

    async findValidPasswordResetVerification(tokenHash) {
        const [rows] = await this.pool.execute(
            `SELECT id, user_id, email, expires_at, consumed_at
         FROM password_reset_verifications
         WHERE token_hash = ?
           AND consumed_at IS NULL
           AND expires_at > NOW()
         LIMIT 1`,
            [tokenHash]
        );
        return rows[0] || null;
    }

    async findByIdWithPassword(id) {
        const [rows] = await this.pool.execute(
            `SELECT id, password_hash, status
         FROM users WHERE id = ? LIMIT 1`,
            [id]
        );
        return rows[0] || null;
    }

    async findByProvider(provider, providerId) {
        const [rows] = await this.pool.execute(
            `SELECT * FROM users
             WHERE (auth_provider = ? AND provider_id = ?)
                OR (provider_id = ?)
             LIMIT 1`,
            [provider, providerId, providerId]
        );
        return rows[0] || null;
    }

    async createOAuthUser({ name, email, authProvider, providerId, avatarUrl = null }) {
        const [r] = await this.pool.execute(
            `INSERT INTO users (name, email, auth_provider, provider_id, avatar_url, email_verified_at)
             VALUES (?, ?, ?, ?, ?, NOW())`,
            [name, email, authProvider, providerId, avatarUrl]
        );
        return this.findById(r.insertId);
    }

    async linkOAuthProvider(userId, authProvider, providerId, avatarUrl = null) {
        await this.pool.execute(
            `UPDATE users
             SET auth_provider = ?,
                 provider_id = COALESCE(provider_id, ?),
                 avatar_url = COALESCE(avatar_url, ?),
                 email_verified_at = COALESCE(email_verified_at, NOW())
             WHERE id = ?`,
            [authProvider, providerId, avatarUrl, userId]
        );
        return this.findById(userId);
    }

    async updateLastLogin(id) {
        await this.pool.execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [id]);
    }

    async saveRefreshToken(userId, tokenHash, expiryDays = 30) {
        await this.pool.execute(
            'INSERT INTO user_refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))',
            [userId, tokenHash, expiryDays]
        );
    }

    async rotateRefreshToken(oldHash, newHash, expiryDays = 30) {
        const connection = await this.pool.getConnection();
        try {
            await connection.beginTransaction();

            const [result] = await connection.execute(
                'UPDATE user_refresh_tokens SET revoked_at = NOW() WHERE token_hash = ? AND revoked_at IS NULL',
                [oldHash]
            );

            if (result.affectedRows === 0) {
                await connection.rollback();
                return false;
            }

            const [rows] = await connection.execute(
                'SELECT user_id FROM user_refresh_tokens WHERE token_hash = ? LIMIT 1',
                [oldHash]
            );

            const userId = rows[0]?.user_id;

            await connection.execute(
                'INSERT INTO user_refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))',
                [userId, newHash, expiryDays]
            );

            await connection.commit();
            return true;
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

    async findRefreshToken(hash) {
        const [rows] = await this.pool.execute(
            `SELECT id, user_id, expires_at, revoked_at FROM user_refresh_tokens
             WHERE token_hash = ? LIMIT 1`,
            [hash]
        );
        return rows[0] || null;
    }

    async revokeRefreshToken(hash) {
        await this.pool.execute(
            'UPDATE user_refresh_tokens SET revoked_at = NOW() WHERE token_hash = ? AND revoked_at IS NULL',
            [hash]
        );
    }

    async revokeAllRefreshTokens(userId) {
        await this.pool.execute(
            'UPDATE user_refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
            [userId]
        );
    }

    async createOtp(userId, otpHash, expiryMinutes = 5) {
        await this.pool.execute('UPDATE user_password_otps SET consumed_at = NOW() WHERE user_id = ? AND consumed_at IS NULL', [userId]);
        await this.pool.execute(
            'INSERT INTO user_password_otps (user_id, otp_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
            [userId, otpHash, expiryMinutes]
        );
    }

    async findActiveOtp(userId) {
        const [rows] = await this.pool.execute(
            `SELECT id, otp_hash, attempts FROM user_password_otps
             WHERE user_id = ? AND consumed_at IS NULL AND expires_at > NOW()
             ORDER BY id DESC LIMIT 1`,
            [userId]
        );
        return rows[0] || null;
    }

    async incrementOtpAttempts(id) {
        await this.pool.execute('UPDATE user_password_otps SET attempts = attempts + 1 WHERE id = ?', [id]);
    }

    async consumeOtp(id) {
        await this.pool.execute('UPDATE user_password_otps SET consumed_at = NOW() WHERE id = ?', [id]);
    }

    async createPasswordResetVerification(userId, email, tokenHash, expiryMinutes = 10) {
        await this.pool.execute(
            `UPDATE password_reset_verifications
             SET consumed_at = NOW()
             WHERE user_id = ? AND consumed_at IS NULL`,
            [userId]
        );
        await this.pool.execute(
            `INSERT INTO password_reset_verifications (user_id, email, token_hash, expires_at)
             VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
            [userId, email, tokenHash, expiryMinutes]
        );
    }

    async resetPasswordWithVerifiedToken({ tokenHash, passwordHash }) {
        const connection = await this.pool.getConnection();
        try {
            await connection.beginTransaction();

            // Lock row FOR UPDATE to prevent race conditions or replay
            const [rows] = await connection.execute(
                `SELECT id, user_id, expires_at, consumed_at
                 FROM password_reset_verifications
                 WHERE token_hash = ?
                 FOR UPDATE`,
                [tokenHash]
            );

            const verification = rows[0];
            if (!verification) {
                await connection.rollback();
                return { error: 'INVALID_TOKEN', message: 'Invalid or expired password reset token' };
            }

            if (verification.consumed_at) {
                await connection.rollback();
                return { error: 'TOKEN_ALREADY_USED', message: 'Password reset token has already been used' };
            }

            const [checkExpiry] = await connection.execute(
                `SELECT (NOW() > ?) AS is_expired`,
                [verification.expires_at]
            );
            if (checkExpiry[0]?.is_expired) {
                await connection.rollback();
                return { error: 'TOKEN_EXPIRED', message: 'Password reset token has expired' };
            }

            // Update user password
            await connection.execute(
                'UPDATE users SET password_hash = ? WHERE id = ?',
                [passwordHash, verification.user_id]
            );

            // Invalidate all active refresh tokens for the user
            await connection.execute(
                'UPDATE user_refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
                [verification.user_id]
            );

            // Mark token as consumed
            await connection.execute(
                'UPDATE password_reset_verifications SET consumed_at = NOW() WHERE id = ?',
                [verification.id]
            );

            await connection.commit();
            return { success: true };
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

    async updatePassword(userId, hash) {
        await this.pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [hash, userId]);
        await this.revokeAllRefreshTokens(userId);
    }

    async findLatestSupportTicketStatus(userId) {
        const [rows] = await this.pool.execute(
            `SELECT ticket_reference, status, decision
             FROM support_tickets
             WHERE user_id = ?
             ORDER BY created_at DESC, id DESC
             LIMIT 1`,
            [userId]
        );
        return rows[0] || null;
    }

    // User flow reinstate
    async findPendingReinstateRequest(userId) {
        const [rows] = await this.pool.execute(
            `SELECT id, created_at
             FROM user_reinstate_requests
             WHERE user_id = ? AND status = 'pending'
             LIMIT 1`,
            [userId]
        );
        return rows[0] || null;
    }

    async createReinstateRequest({ userId, email, message }) {
        const connection = await this.pool.getConnection();

        try {
            await connection.beginTransaction();

            // Keep the legacy request row for existing mobile / admin compatibility
            const [r] = await connection.execute(
                `INSERT INTO user_reinstate_requests (user_id, email, message)
                 VALUES (?, ?, ?)`,
                [userId, email, message]
            );
            const requestId = r.insertId;

            // Every appeal also becomes a first-class support ticket
            const ticket = await insertSupportTicketWithConnection(connection, {
                userId,
                queryDescription: message,
                legacyRequestId: requestId,
            });

            await connection.commit();
            return {
                requestId,
                ticketId: ticket.id,
                ticketReference: ticket.ticket_reference,
            };
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }
}