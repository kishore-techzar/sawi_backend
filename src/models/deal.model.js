import pool from '../config/database.js';

export const lockConversationModel = async (connection, conversationId) => {
    const [rows] = await connection.query(
        `SELECT *
         FROM conversations
         WHERE id = ?
         LIMIT 1
         FOR UPDATE`,
        [conversationId]
    );
    return rows[0] || null;
};

export const lockListingModel = async (connection, listingId) => {
    const [rows] = await connection.query(
        `SELECT id, user_id, title, price, currency, status
         FROM listings
         WHERE id = ?
         LIMIT 1
         FOR UPDATE`,
        [listingId]
    );
    return rows[0] || null;
};

export const setListingStatusModel = async (connection, listingId, status) => {
    await connection.execute(
        `UPDATE listings
         SET status = ?, updated_at = NOW()
         WHERE id = ?`,
        [status, listingId]
    );
};

export const getDealByConversationModel = async (conversationId, conn = pool) => {
    const [rows] = await conn.query(
        `SELECT *
         FROM deals
         WHERE conversation_id = ?
         LIMIT 1`,
        [conversationId]
    );
    return rows[0] || null;
};

export const getDealByIdModel = async (dealId, conn = pool) => {
    const [rows] = await conn.query(
        `SELECT *
         FROM deals
         WHERE id = ?
         LIMIT 1`,
        [dealId]
    );
    return rows[0] || null;
};

export const lockDealByConversationModel = async (connection, conversationId) => {
    const [rows] = await connection.query(
        `SELECT *
         FROM deals
         WHERE conversation_id = ?
         LIMIT 1
         FOR UPDATE`,
        [conversationId]
    );
    return rows[0] || null;
};

export const findOtherActiveDealForListingModel = async (
    listingId,
    excludeConversationId,
    conn = pool
) => {
    const [rows] = await conn.query(
        `SELECT id, conversation_id, buyer_id, seller_id, status
         FROM deals
         WHERE listing_id = ?
           AND conversation_id <> ?
           AND status IN ('marked_sold', 'completed')
         LIMIT 1`,
        [listingId, excludeConversationId]
    );
    return rows[0] || null;
};

export const createDealModel = async (
    connection,
    { conversationId, listingId, buyerId, sellerId, finalPrice, currency }
) => {
    const [result] = await connection.execute(
        `INSERT INTO deals
            (conversation_id, listing_id, buyer_id, seller_id, status, final_price, currency)
         VALUES (?, ?, ?, ?, 'marked_sold', ?, ?)`,
        [conversationId, listingId, buyerId, sellerId, finalPrice, currency]
    );
    return result.insertId;
};

export const resetDealMarkedSoldModel = async (
    connection,
    dealId,
    { finalPrice, currency }
) => {
    await connection.execute(
        `UPDATE deals
         SET status = 'marked_sold',
             final_price = ?,
             currency = ?,
             marked_sold_at = NOW(),
             buyer_confirmed_at = NULL,
             declined_at = NULL,
             decline_reason = NULL,
             review_dismissed_at = NULL,
             updated_at = NOW()
         WHERE id = ?`,
        [finalPrice, currency, dealId]
    );
};

export const setDealCompletedModel = async (connection, dealId) => {
    await connection.execute(
        `UPDATE deals
         SET status = 'completed',
             buyer_confirmed_at = NOW(),
             updated_at = NOW()
         WHERE id = ?`,
        [dealId]
    );
};

export const setDealDeclinedModel = async (connection, dealId, reason = null) => {
    await connection.execute(
        `UPDATE deals
         SET status = 'declined',
             declined_at = NOW(),
             decline_reason = ?,
             buyer_confirmed_at = NULL,
             review_dismissed_at = NULL,
             updated_at = NOW()
         WHERE id = ?`,
        [reason, dealId]
    );
};

export const setDealReviewDismissedModel = async (connection, dealId) => {
    await connection.execute(
        `UPDATE deals
         SET review_dismissed_at = COALESCE(review_dismissed_at, NOW()),
             updated_at = NOW()
         WHERE id = ?`,
        [dealId]
    );
};

export const getReviewByDealIdModel = async (dealId, conn = pool) => {
    const [rows] = await conn.query(
        `SELECT *
         FROM user_reviews
         WHERE deal_id = ?
         LIMIT 1`,
        [dealId]
    );
    return rows[0] || null;
};

export const insertReviewModel = async (
    connection,
    { dealId, conversationId, reviewerId, sellerId, listingId, rating, comment }
) => {
    const [result] = await connection.execute(
        `INSERT INTO user_reviews
            (reviewer_id, seller_id, listing_id, deal_id, conversation_id, rating, review_text)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [reviewerId, sellerId, listingId, dealId, conversationId, rating, comment]
    );
    return result.insertId;
};

export const getReviewDetailByIdModel = async (reviewId, conn = pool) => {
    const [rows] = await conn.query(
        `SELECT
            r.id,
            r.deal_id,
            r.conversation_id,
            r.listing_id,
            r.reviewer_id,
            r.seller_id,
            r.rating,
            r.review_text,
            r.created_at,
            l.title AS listing_title,
            l.price AS listing_price,
            l.currency AS listing_currency,
            (SELECT li.image_url
             FROM listing_images li
             WHERE li.listing_id = l.id
             ORDER BY li.is_primary DESC, li.display_order ASC, li.id ASC
             LIMIT 1) AS listing_primary_image,
            d.final_price AS deal_final_price,
            d.currency AS deal_currency,
            u.name AS reviewer_name,
            COALESCE(up.avatar_url, u.avatar_url) AS reviewer_avatar_url
         FROM user_reviews r
         INNER JOIN listings l ON l.id = r.listing_id
         LEFT JOIN deals d ON d.id = r.deal_id
         INNER JOIN users u ON u.id = r.reviewer_id
         LEFT JOIN user_profiles up ON up.user_id = r.reviewer_id
         WHERE r.id = ?
         LIMIT 1`,
        [reviewId]
    );
    return rows[0] || null;
};

export const listPendingReviewsModel = async ({
    buyerId,
    includeDismissed = false,
    page = 1,
    limit = 20,
}) => {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const conditions = [
        'd.buyer_id = ?',
        "d.status = 'marked_sold'",
        'NOT EXISTS (SELECT 1 FROM user_reviews r WHERE r.deal_id = d.id)',
        'c.buyer_deleted_at IS NULL',
    ];
    const params = [buyerId];

    if (!includeDismissed) {
        conditions.push('d.review_dismissed_at IS NULL');
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const [countRows] = await pool.query(
        `SELECT COUNT(*) AS total
         FROM deals d
         INNER JOIN conversations c ON c.id = d.conversation_id
         ${whereClause}`,
        params
    );
    const total = Number(countRows[0]?.total || 0);

    const [rows] = await pool.query(
        `SELECT
            d.id AS deal_id,
            d.conversation_id,
            d.listing_id,
            d.buyer_id,
            d.seller_id,
            d.status,
            d.final_price,
            d.currency,
            d.marked_sold_at,
            d.review_dismissed_at,
            l.title AS listing_title,
            l.price AS listing_price,
            l.currency AS listing_currency,
            l.status AS listing_status,
            (SELECT li.image_url
             FROM listing_images li
             WHERE li.listing_id = l.id
             ORDER BY li.is_primary DESC, li.display_order ASC, li.id ASC
             LIMIT 1) AS listing_primary_image,
            su.name AS seller_name,
            COALESCE(sp.avatar_url, su.avatar_url) AS seller_avatar_url
         FROM deals d
         INNER JOIN conversations c ON c.id = d.conversation_id
         INNER JOIN listings l ON l.id = d.listing_id
         INNER JOIN users su ON su.id = d.seller_id
         LEFT JOIN user_profiles sp ON sp.user_id = d.seller_id
         ${whereClause}
         ORDER BY d.marked_sold_at DESC, d.id DESC
         LIMIT ? OFFSET ?`,
        [...params, limitNum, offset]
    );

    return {
        rows,
        pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            totalPages: Math.ceil(total / limitNum) || 1,
        },
    };
};
