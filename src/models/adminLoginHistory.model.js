import geoip from 'geoip-lite';
import pool from '../config/database.js';

const COUNTRY_NAMES = {
    AE: 'UAE',
    IN: 'India',
};

export const resolveLocationFromIp = (rawIp = '') => {
    const cleanIp = String(rawIp || '').replace(/^::ffff:/i, '').split(',')[0].trim();

    const isLoopback = !cleanIp || cleanIp === '127.0.0.1' || cleanIp === '::1';
    const lookupIp = isLoopback && config.devTestIp ? config.devTestIp.trim() : cleanIp;

    if (!lookupIp || lookupIp === '127.0.0.1' || lookupIp === '::1') {
        return null;
    }

    const geo = geoip.lookup(lookupIp);
    console.log('[GeoIP Debug]', { rawIp, lookupIp, geo });

    if (!geo) return null;

    const country = COUNTRY_NAMES[geo.country] || geo.country;
    const parts = [geo.city, country].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : null;
};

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

export const getAdminLoginHistoryByAdminId = async (adminId, limit = 10, offset = 0) => {
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [[{ total }]] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM admin_login_history
         WHERE admin_id = ?`,
        [adminId]
    );

    const [rows] = await pool.execute(
        `SELECT id, admin_id, ip_address, user_agent, status, failure_reason, logged_in_at
         FROM admin_login_history
         WHERE admin_id = ?
         ORDER BY logged_in_at DESC, id DESC
         LIMIT ${safeLimit} OFFSET ${safeOffset}`,
        [adminId]
    );
    return { rows, total: Number(total) || 0 };
};

export const deleteAdminLoginHistoryById = async (id, adminId) => {
    const [result] = await pool.execute(
        `DELETE FROM admin_login_history
         WHERE id = ? AND admin_id = ?`,
        [id, adminId]
    );
    return result.affectedRows > 0;
};

export const deleteAdminLoginHistoryByIds = async (ids, adminId) => {
    if (!Array.isArray(ids) || ids.length === 0) return 0;
    const placeholders = ids.map(() => '?').join(', ');
    const [result] = await pool.execute(
        `DELETE FROM admin_login_history
         WHERE admin_id = ? AND id IN (${placeholders})`,
        [adminId, ...ids]
    );
    return result.affectedRows;
};

export const deleteOldAdminLoginHistory = async (retentionDays = 30) => {
    const safeDays = Math.max(Number(retentionDays) || 30, 1);
    const [result] = await pool.execute(
        `DELETE FROM admin_login_history
         WHERE logged_in_at < DATE_SUB(NOW(), INTERVAL ? DAY)`,
        [safeDays]
    );
    return result.affectedRows;
};