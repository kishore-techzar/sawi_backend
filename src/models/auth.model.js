export class AuthModel {
    constructor(pool) { this.pool = pool; }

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
            `SELECT id,name,email,phone,auth_provider,status,email_verified_at,created_at
       FROM users WHERE id=? LIMIT 1`, [id]);
        return rows[0] || null;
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
