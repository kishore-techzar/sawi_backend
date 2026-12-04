import pool from '../config/database.js';

/**
 * List & search users with pagination and status filters
 */
export const listUsersModel = async ({
    search = '',
    status = '',
    auth_provider = '',
    page = 1,
    limit = 10,
    sortBy = 'created_at',
    sortOrder = 'DESC',
}) => {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const offset = (pageNum - 1) * limitNum;

    const allowedSortFields = ['id', 'name', 'email', 'created_at', 'last_login_at', 'status'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'created_at';
    const safeSortOrder = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const conditions = [];
    const params = [];

    if (search && search.trim()) {
        conditions.push('(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
        const searchPattern = `%${search.trim()}%`;
        params.push(searchPattern, searchPattern, searchPattern);
    }

    if (status && status.trim()) {
        conditions.push('u.status = ?');
        params.push(status.trim());
    }

    if (auth_provider && auth_provider.trim()) {
        conditions.push('u.auth_provider = ?');
        params.push(auth_provider.trim());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Count query
    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM users u ${whereClause}`,
        params
    );
    const total = countRows[0]?.total || 0;

    // Data query
    const [rows] = await pool.execute(
        `SELECT 
            u.id,
            COALESCE(p.display_name, u.name) AS name,
            u.email,
            u.phone,
            COALESCE(p.avatar_url, u.avatar_url) AS avatar_url,
            u.auth_provider,
            u.status,
            u.token_version,
            u.suspended_at,
            u.suspended_by,
            u.suspension_reason,
            u.email_verified_at,
            u.last_login_at,
            u.created_at,
            u.updated_at,
            p.display_name,
            p.emirate,
            p.city,
            p.area_name,
            p.lat,
            p.lng,
            COALESCE(l_stats.live_posts_count, 0) AS live_posts_count,
            COALESCE(l_stats.sold_posts_count, 0) AS sold_posts_count,
            COALESCE(l_stats.total_posts_count, 0) AS total_posts_count,
            ROUND(COALESCE(r_stats.avg_rating, 0), 1) AS avg_rating,
            COALESCE(r_stats.reviews_count, 0) AS reviews_count,
            COALESCE(rep_stats.reports_count, 0) AS reports_count
         FROM users u
         LEFT JOIN user_profiles p ON p.user_id = u.id
         LEFT JOIN (
            SELECT 
                user_id,
                COUNT(*) AS total_posts_count,
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS live_posts_count,
                SUM(CASE WHEN status = 'sold' THEN 1 ELSE 0 END) AS sold_posts_count
            FROM listings
            GROUP BY user_id
         ) l_stats ON l_stats.user_id = u.id
         LEFT JOIN (
            SELECT 
                seller_id,
                AVG(rating) AS avg_rating,
                COUNT(*) AS reviews_count
            FROM user_reviews
            GROUP BY seller_id
         ) r_stats ON r_stats.seller_id = u.id
         LEFT JOIN (
            SELECT 
                reported_user_id,
                COUNT(*) AS reports_count
            FROM reported_content
            GROUP BY reported_user_id
         ) rep_stats ON rep_stats.reported_user_id = u.id
         ${whereClause}
         ORDER BY u.${safeSortBy} ${safeSortOrder}
         LIMIT ? OFFSET ?`,
        [...params, String(limitNum), String(offset)]
    );

    return {
        users: rows,
        pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            totalPages: Math.ceil(total / limitNum) || 1,
        },
    };
};

/**
 * Get single user complete details including profile and warning history
 */
export const getUserCompleteDetailsModel = async (userId) => {
    const [userRows] = await pool.execute(
        `SELECT 
            u.id,
            COALESCE(p.display_name, u.name) AS name,
            u.email,
            u.phone,
            COALESCE(p.avatar_url, u.avatar_url) AS avatar_url,
            u.auth_provider,
            u.status,
            u.token_version,
            u.suspended_at,
            u.suspended_by,
            u.suspension_reason,
            u.email_verified_at,
            u.last_login_at,
            u.created_at,
            u.updated_at,
            p.display_name,
            p.emirate,
            p.city,
            p.area_name,
            p.lat,
            p.lng,
            p.address_line1,
            p.address_line2,
            COALESCE(l_stats.live_posts_count, 0) AS live_posts_count,
            COALESCE(l_stats.sold_posts_count, 0) AS sold_posts_count,
            COALESCE(l_stats.total_posts_count, 0) AS total_posts_count,
            ROUND(COALESCE(r_stats.avg_rating, 0), 1) AS avg_rating,
            COALESCE(r_stats.reviews_count, 0) AS reviews_count,
            COALESCE(rep_stats.reports_count, 0) AS reports_against_user
         FROM users u
         LEFT JOIN user_profiles p ON p.user_id = u.id
         LEFT JOIN (
            SELECT 
                user_id,
                COUNT(*) AS total_posts_count,
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS live_posts_count,
                SUM(CASE WHEN status = 'sold' THEN 1 ELSE 0 END) AS sold_posts_count
            FROM listings
            WHERE user_id = ?
            GROUP BY user_id
         ) l_stats ON l_stats.user_id = u.id
         LEFT JOIN (
            SELECT 
                seller_id,
                AVG(rating) AS avg_rating,
                COUNT(*) AS reviews_count
            FROM user_reviews
            WHERE seller_id = ?
            GROUP BY seller_id
         ) r_stats ON r_stats.seller_id = u.id
         LEFT JOIN (
            SELECT 
                reported_user_id,
                COUNT(*) AS reports_count
            FROM reported_content
            WHERE reported_user_id = ?
            GROUP BY reported_user_id
         ) rep_stats ON rep_stats.reported_user_id = u.id
         WHERE u.id = ?
         LIMIT 1`,
        [userId, userId, userId, userId]
    );

    if (userRows.length === 0) return null;

    const user = userRows[0];

    // Fetch latest posts for this user (matches Client Figma "LATEST POSTS" drawer section)
    const [latestPosts] = await pool.query(
        `SELECT 
            l.id,
            l.title,
            l.price,
            l.currency,
            l.status,
            l.created_at,
            (SELECT li.image_url FROM listing_images li WHERE li.listing_id = l.id ORDER BY li.is_primary DESC, li.display_order ASC LIMIT 1) AS primary_image
         FROM listings l
         WHERE l.user_id = ?
         ORDER BY l.created_at DESC
         LIMIT 5`,
        [userId]
    );

    user.latest_posts = latestPosts;

    // Fetch warnings history
    const [warnings] = await pool.execute(
        `SELECT 
            w.id,
            w.reason,
            w.created_at,
            a.name AS admin_name,
            a.email AS admin_email
         FROM user_warnings w
         LEFT JOIN admins a ON a.id = w.admin_id
         WHERE w.user_id = ?
         ORDER BY w.id DESC`,
        [userId]
    );

    user.warnings = warnings;
    return user;
};

/**
 * Add a formal warning to user record
 */
export const addUserWarningModel = async (userId, adminId, reason) => {
    const [r] = await pool.execute(
        `INSERT INTO user_warnings (user_id, admin_id, reason)
         VALUES (?, ?, ?)`,
        [userId, adminId, reason]
    );
    return r.insertId;
};

/**
 * Suspend a user with reason and increment token_version for instant session termination
 */
export const suspendUserModel = async (userId, adminId, reason) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        // Increment token_version to invalidate JWTs, mark status suspended
        const [r] = await connection.execute(
            `UPDATE users
             SET status = 'suspended',
                 token_version = token_version + 1,
                 suspended_at = NOW(),
                 suspended_by = ?,
                 suspension_reason = ?
             WHERE id = ?`,
            [adminId, reason, userId]
        );

        if (r.affectedRows === 0) {
            await connection.rollback();
            return null;
        }

        // Revoke all refresh tokens
        await connection.execute(
            `UPDATE user_refresh_tokens
             SET revoked_at = NOW()
             WHERE user_id = ? AND revoked_at IS NULL`,
            [userId]
        );

        await connection.commit();
        return true;
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally {
        connection.release();
    }
};

/**
 * Reinstate (un-suspend) a user
 */
export const reinstateUserModel = async (userId) => {
    const [r] = await pool.execute(
        `UPDATE users
         SET status = 'active',
             suspended_at = NULL,
             suspended_by = NULL,
             suspension_reason = NULL
         WHERE id = ?`,
        [userId]
    );
    return r.affectedRows > 0;
};
