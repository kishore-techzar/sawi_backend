import pool from '../config/database.js';

/**
 * List & search posts for Admin Panel with tab counts (All, Live, Sold, Reported)
 */
export const listAdminPostsModel = async ({
    search = '',
    tab = 'all', // 'all' | 'live' | 'sold' | 'reported'
    status = '',
    userId = '',
    sortBy = 'newest',
    page = 1,
    limit = 10,
}) => {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const offset = (pageNum - 1) * limitNum;

    const conditions = [];
    const params = [];

    if (tab === 'live') {
        conditions.push("l.status = 'active'");
    } else if (tab === 'sold') {
        conditions.push("l.status = 'sold'");
    } else if (tab === 'reported') {
        conditions.push("COALESCE(rep.reports_count, 0) > 0");
    }

    if (status && status.trim() && status !== 'all') {
        conditions.push('l.status = ?');
        params.push(status.trim());
    }

    if (userId) {
        conditions.push('l.user_id = ?');
        params.push(Number(userId));
    }

    if (search && search.trim()) {
        conditions.push('(l.title LIKE ? OR u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
        const pattern = `%${search.trim()}%`;
        params.push(pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    let orderClause = 'ORDER BY l.created_at DESC';
    if (sortBy === 'oldest') orderClause = 'ORDER BY l.created_at ASC';
    else if (sortBy === 'price_desc') orderClause = 'ORDER BY l.price DESC';
    else if (sortBy === 'price_asc') orderClause = 'ORDER BY l.price ASC';

    const [countRows] = await pool.query(
        `SELECT COUNT(*) AS total
         FROM listings l
         INNER JOIN users u ON u.id = l.user_id
         LEFT JOIN (
            SELECT
                rc.listing_id,
                COUNT(*) AS reports_count,
                SUBSTRING_INDEX(GROUP_CONCAT(rc.reason ORDER BY rc.created_at DESC SEPARATOR '||'), '||', 1) AS report_reason,
                SUBSTRING_INDEX(GROUP_CONCAT(ru.name ORDER BY rc.created_at DESC SEPARATOR '||'), '||', 1) AS reporter_name
            FROM reported_content rc
            LEFT JOIN users ru ON ru.id = rc.reporter_id
            WHERE rc.listing_id IS NOT NULL AND rc.status = 'pending'
            GROUP BY rc.listing_id
         ) rep ON rep.listing_id = l.id
         ${whereClause}`,
        params
    );
    const total = countRows[0]?.total || 0;

    // Tab counts
    const [tabCountsRows] = await pool.query(
        `SELECT
            COUNT(*) AS all_count,
            SUM(CASE WHEN l.status = 'active' THEN 1 ELSE 0 END) AS live_count,
            SUM(CASE WHEN l.status = 'sold' THEN 1 ELSE 0 END) AS sold_count,
            SUM(CASE WHEN COALESCE(rep.reports_count, 0) > 0 THEN 1 ELSE 0 END) AS reported_count
         FROM listings l
         LEFT JOIN (
            SELECT
                rc.listing_id,
                COUNT(*) AS reports_count,
                SUBSTRING_INDEX(GROUP_CONCAT(rc.reason ORDER BY rc.created_at DESC SEPARATOR '||'), '||', 1) AS report_reason,
                SUBSTRING_INDEX(GROUP_CONCAT(ru.name ORDER BY rc.created_at DESC SEPARATOR '||'), '||', 1) AS reporter_name
            FROM reported_content rc
            LEFT JOIN users ru ON ru.id = rc.reporter_id
            WHERE rc.listing_id IS NOT NULL AND rc.status = 'pending'
            GROUP BY rc.listing_id
         ) rep ON rep.listing_id = l.id`
    );

    const [rows] = await pool.query(
        `SELECT
            l.id,
            l.user_id,
            l.category_id,
            l.subcategory_id,
            l.title,
            l.price,
            l.currency,
            l.status,
            l.views_count,
            l.favorites_count AS likes_count,
            0 AS comments_count,
            l.created_at,
            cat.name_en AS category_name,
            sub.name_en AS subcategory_name,
            u.name AS seller_name,
            u.email AS seller_email,
            COALESCE(rep.reports_count, 0) AS reports_count,
            rep.report_reason,
            rep.reporter_name,
            (SELECT li.image_url FROM listing_images li WHERE li.listing_id = l.id ORDER BY li.is_primary DESC, li.display_order ASC LIMIT 1) AS primary_image
         FROM listings l
         INNER JOIN categories cat ON cat.id = l.category_id
         LEFT JOIN categories sub ON sub.id = l.subcategory_id
         INNER JOIN users u ON u.id = l.user_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN (
            SELECT
                rc.listing_id,
                COUNT(*) AS reports_count,
                SUBSTRING_INDEX(GROUP_CONCAT(rc.reason ORDER BY rc.created_at DESC SEPARATOR '||'), '||', 1) AS report_reason,
                SUBSTRING_INDEX(GROUP_CONCAT(ru.name ORDER BY rc.created_at DESC SEPARATOR '||'), '||', 1) AS reporter_name
            FROM reported_content rc
            LEFT JOIN users ru ON ru.id = rc.reporter_id
            WHERE rc.listing_id IS NOT NULL AND rc.status = 'pending'
            GROUP BY rc.listing_id
         ) rep ON rep.listing_id = l.id
         ${whereClause}
         ${orderClause}
         LIMIT ? OFFSET ?`,
        [...params, limitNum, offset]
    );
  
        if (rows.length > 0) {
        const postIds = rows.map((r) => r.id);
        const [imageRows] = await pool.query(
            `SELECT id, listing_id, image_url, display_order, is_primary
             FROM listing_images
             WHERE listing_id IN (?)
             ORDER BY is_primary DESC, display_order ASC`,
            [postIds]
        );

        const imagesByPost = new Map();
        for (const img of imageRows) {
            if (!imagesByPost.has(img.listing_id)) {
                imagesByPost.set(img.listing_id, []);
            }
            imagesByPost.get(img.listing_id).push({
                id: img.id,
                image_url: img.image_url,
                display_order: img.display_order,
                is_primary: img.is_primary,
            });
        }

        for (const row of rows) {
            row.images = imagesByPost.get(row.id) || [];
        }
    }

    return {
        posts: rows,
        counts: {
            all: Number(tabCountsRows[0]?.all_count || 0),
            live: Number(tabCountsRows[0]?.live_count || 0),
            sold: Number(tabCountsRows[0]?.sold_count || 0),
            reported: Number(tabCountsRows[0]?.reported_count || 0),
        },
        pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            totalPages: Math.ceil(total / limitNum) || 1,
        },
    };
};

/**
 * Get single post complete details for Admin Side Drawer
 */
export const getAdminPostDetailsModel = async (postId) => {
    const [rows] = await pool.query(
        `SELECT
            l.*,
            l.favorites_count AS likes_count,
            0 AS comments_count,
            cat.name_en AS category_name,
            sub.name_en AS subcategory_name,
            u.name AS seller_name,
            u.email AS seller_email
         FROM listings l
         INNER JOIN categories cat ON cat.id = l.category_id
         LEFT JOIN categories sub ON sub.id = l.subcategory_id
         INNER JOIN users u ON u.id = l.user_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         WHERE l.id = ?
         LIMIT 1`,
        [postId]
    );

    if (rows.length === 0) return null;
    const post = rows[0];

    const [images] = await pool.query(
        `SELECT id, image_url, is_primary FROM listing_images WHERE listing_id = ? ORDER BY display_order ASC, id ASC`,
        [postId]
    );

    const [reports] = await pool.query(
        `SELECT rc.id, rc.reason, rc.details, rc.status, rc.created_at, u.name AS reporter_name
         FROM reported_content rc
         LEFT JOIN users u ON u.id = rc.reporter_id
         WHERE rc.listing_id = ? AND rc.status = 'pending'
         ORDER BY rc.created_at DESC`,
        [postId]
    );

    post.images = images;
    post.reports = reports;
    post.reports_count = reports.length;
    return post;
};

/**
 * Remove post by Admin
 */
export const removeAdminPostModel = async (postId) => {
    const [result] = await pool.execute(`DELETE FROM listings WHERE id = ?`, [postId]);
    return result.affectedRows > 0;
};

/**
 * Dismiss all pending reports on a post
 */
export const dismissPostReportsModel = async (postId, adminId) => {
    const [result] = await pool.execute(
        `UPDATE reported_content
         SET status = 'dismissed', resolved_by = ?, resolved_at = UTC_TIMESTAMP()
         WHERE listing_id = ? AND status = 'pending'`,
        [adminId, postId]
    );
    return result.affectedRows;
};
