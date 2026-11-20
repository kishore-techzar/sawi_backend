import pool from '../config/database.js';

export const createAdminLoginHistory = async ({
    adminId,
    ipAddress = null,
    userAgent = null,
    status = 'success',
    failureReason = null,
}) => {
    const [result] = await pool.execute(
        `INSERT INTO admin_login_history (admin_id, ip_address, user_agent, status, failure_reason)
         VALUES (?, ?, ?, ?, ?)`,
        [adminId, ipAddress, userAgent, status, failureReason]
    );
    return result.insertId;
};

export const getAdminLoginHistoryByAdminId = async (adminId, limit = 25) => {
    const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
    const [rows] = await pool.execute(
        `SELECT id, admin_id, ip_address, user_agent, status, failure_reason, logged_in_at
         FROM admin_login_history
         WHERE admin_id = ?
         ORDER BY logged_in_at DESC, id DESC
         LIMIT ${safeLimit}`,
        [adminId]
    );
    return rows;
};