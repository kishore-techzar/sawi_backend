export class AuthModel {
    constructor(pool) { this.pool = pool; }

    // create registration with OTP
    async createRegistrationOtp(email, otpHash, expiresAt) {
        await this.pool.execute(
            `UPDATE user_registration_otps
             SET consumed_at = UTC_TIMESTAMP()
             WHERE email = ? AND consumed_at IS NULL`,
            [email]
        );
        await this.pool.execute(
            `INSERT INTO user_registration_otps (email, otp_hash, expires_at)
             VALUES (?, ?, ?)`,
            [email, otpHash, expiresAt]
        );
    }

    async findActiveRegistrationOtp(email) {
        const [rows] = await this.pool.execute(
            `SELECT id, otp_hash, attempts, verified_at
             FROM user_registration_otps
             WHERE email = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP()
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
            'UPDATE user_registration_otps SET verified_at = COALESCE(verified_at, UTC_TIMESTAMP()) WHERE id = ?',
            [id]
        );
    }

    async consumeRegistrationOtp(id) {
        await this.pool.execute(
            'UPDATE user_registration_otps SET consumed_at = UTC_TIMESTAMP() WHERE id = ?',
            [id]
        );
    }

    async markEmailVerified(userId) {
        await this.pool.execute(
            'UPDATE users SET email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP()) WHERE id = ?',
            [userId]
        );
    }

    async createUser({ name, email, phone, passwordHash }) {
        const [r] = await this.pool.execute(
            `INSERT INTO users (name,email,phone,password_hash,auth_provider)
       VALUES (?,?,?,?, 'local')`, [name, email, phone, passwordHash]);
        return this.findById(r.insertId);
    }
    async findByEmail(email) {
        const [rows] = await this.pool.execute('SELECT * FROM users WHERE email=? LIMIT 1', [email]);
        return rows[0] || null;
    }

    async findById(id) {
        const [rows] = await this.pool.execute(
            `SELECT id, name, email, phone, avatar_url, auth_provider, status, email_verified_at, created_at
             FROM users WHERE id = ? LIMIT 1`,
            [id]
        );
        return rows[0] || null;
    }

    // For social media providers

    async findByProvider(provider, providerId) {
        const [rows] = await this.pool.execute(
            'SELECT * FROM users WHERE auth_provider = ? AND provider_id = ? LIMIT 1',
            [provider, providerId]
        );
        return rows[0] || null;
    }

    async createOAuthUser({ name, email, authProvider, providerId, avatarUrl = null }) {
        const [r] = await this.pool.execute(
            `INSERT INTO users (name, email, auth_provider, provider_id, avatar_url, email_verified_at)
             VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
            [name, email, authProvider, providerId, avatarUrl]
        );
        return this.findById(r.insertId);
    }

    async linkOAuthProvider(userId, providerId, avatarUrl = null) {
        await this.pool.execute(
            `UPDATE users
             SET provider_id = COALESCE(provider_id, ?),
                 avatar_url = COALESCE(avatar_url, ?),
                 email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP())
             WHERE id = ?`,
            [providerId, avatarUrl, userId]
        );
        return this.findById(userId);
    }
    async updateLastLogin(id) { await this.pool.execute('UPDATE users SET last_login_at=UTC_TIMESTAMP() WHERE id=?', [id]); }
    async saveRefreshToken(userId, tokenHash, expiresAt) {
        await this.pool.execute('INSERT INTO user_refresh_tokens (user_id,token_hash,expires_at) VALUES (?,?,?)', [userId, tokenHash, expiresAt]);
    }
    async findRefreshToken(hash) {
        const [rows] = await this.pool.execute(
            `SELECT id,user_id,expires_at FROM user_refresh_tokens
       WHERE token_hash=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP() LIMIT 1`, [hash]);
        return rows[0] || null;
    }
    async revokeRefreshToken(hash) {
        await this.pool.execute('UPDATE user_refresh_tokens SET revoked_at=UTC_TIMESTAMP() WHERE token_hash=? AND revoked_at IS NULL', [hash]);
    }
    async revokeAllRefreshTokens(userId) {
        await this.pool.execute('UPDATE user_refresh_tokens SET revoked_at=UTC_TIMESTAMP() WHERE user_id=? AND revoked_at IS NULL', [userId]);
    }
    async createOtp(userId, otpHash, expiresAt) {
        await this.pool.execute('UPDATE user_password_otps SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND consumed_at IS NULL', [userId]);
        await this.pool.execute('INSERT INTO user_password_otps (user_id,otp_hash,expires_at) VALUES (?,?,?)', [userId, otpHash, expiresAt]);
    }
    async findActiveOtp(userId) {
        const [rows] = await this.pool.execute(
            `SELECT id,otp_hash,attempts FROM user_password_otps
       WHERE user_id=? AND consumed_at IS NULL AND expires_at>UTC_TIMESTAMP()
       ORDER BY id DESC LIMIT 1`, [userId]);
        return rows[0] || null;
    }
    async incrementOtpAttempts(id) { await this.pool.execute('UPDATE user_password_otps SET attempts=attempts+1 WHERE id=?', [id]); }
    async consumeOtp(id) { await this.pool.execute('UPDATE user_password_otps SET consumed_at=UTC_TIMESTAMP() WHERE id=?', [id]); }
    async updatePassword(userId, hash) {
        await this.pool.execute('UPDATE users SET password_hash=? WHERE id=?', [hash, userId]);
        await this.revokeAllRefreshTokens(userId);
    }
}
