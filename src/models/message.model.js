import pool from '../config/database.js';

const ACTIVE_NOW_WINDOW = 'INTERVAL 5 MINUTE';

/**
 * Update the user's presence timestamp (throttled to once per minute).
 */
export const touchUserActivityModel = async (userId) => {
    await pool.execute(
        `UPDATE users
         SET last_active_at = NOW()
         WHERE id = ?
           AND (last_active_at IS NULL OR last_active_at < DATE_SUB(NOW(), INTERVAL 1 MINUTE))`,
        [userId]
    );
};

/**
 * Force-update presence (used on socket connect/disconnect).
 * Returns the updated last_active_at timestamp.
 */
export const setUserLastActiveNowModel = async (userId) => {
    await pool.execute(
        `UPDATE users
         SET last_active_at = NOW()
         WHERE id = ?`,
        [userId]
    );
    const [rows] = await pool.query(
        `SELECT last_active_at
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [userId]
    );
    return rows[0]?.last_active_at || null;
};

/**
 * All users who share a conversation with this user (for presence fan-out).
 */
export const getConversationPartnerIdsModel = async (userId) => {
    const [rows] = await pool.query(
        `SELECT DISTINCT
            CASE WHEN buyer_id = ? THEN seller_id ELSE buyer_id END AS partner_id
         FROM conversations
         WHERE buyer_id = ? OR seller_id = ?`,
        [userId, userId, userId]
    );
    return rows.map((row) => Number(row.partner_id)).filter(Boolean);
};

export const findListingForConversationModel = async (listingId, conn = pool) => {
    const [rows] = await conn.query(
        `SELECT
            l.id,
            l.user_id,
            l.title,
            l.price,
            l.currency,
            l.status,
            (SELECT li.image_url
             FROM listing_images li
             WHERE li.listing_id = l.id
             ORDER BY li.is_primary DESC, li.display_order ASC, li.id ASC
             LIMIT 1) AS primary_image
         FROM listings l
         WHERE l.id = ?
         LIMIT 1`,
        [listingId]
    );
    return rows[0] || null;
};

export const findUserBasicModel = async (userId, conn = pool) => {
    const [rows] = await conn.query(
        `SELECT
            u.id,
            u.name,
            COALESCE(up.avatar_url, u.avatar_url) AS avatar_url,
            u.status,
            u.last_active_at
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         WHERE u.id = ?
         LIMIT 1`,
        [userId]
    );
    return rows[0] || null;
};

export const findConversationBetweenModel = async (
    listingId,
    buyerId,
    sellerId,
    conn = pool
) => {
    const [rows] = await conn.query(
        `SELECT *
         FROM conversations
         WHERE listing_id = ? AND buyer_id = ? AND seller_id = ?
         LIMIT 1`,
        [listingId, buyerId, sellerId]
    );
    return rows[0] || null;
};

export const createConversationModel = async (
    { listingId, buyerId, sellerId },
    conn = pool
) => {
    const [result] = await conn.execute(
        `INSERT INTO conversations (listing_id, buyer_id, seller_id)
         VALUES (?, ?, ?)`,
        [listingId, buyerId, sellerId]
    );
    return result.insertId;
};

export const getConversationRawByIdModel = async (conversationId, conn = pool) => {
    const [rows] = await conn.query(
        `SELECT *
         FROM conversations
         WHERE id = ?
         LIMIT 1`,
        [conversationId]
    );
    return rows[0] || null;
};

export const restoreConversationForUserModel = async (conversationId, userId) => {
    await pool.execute(
        `UPDATE conversations
         SET buyer_deleted_at = CASE WHEN buyer_id = ? THEN NULL ELSE buyer_deleted_at END,
             seller_deleted_at = CASE WHEN seller_id = ? THEN NULL ELSE seller_deleted_at END
         WHERE id = ?`,
        [userId, userId, conversationId]
    );
};

export const deleteConversationForUserModel = async (conversationId, userId) => {
    // Per-user delete = hide chat from that user's list + clear their visible history.
    // `buyer_cleared_at` / `seller_cleared_at` is the history cutoff; when a new message
    // arrives the chat is restored (deleted_at = NULL) but old messages stay hidden.
    // Also mark everything read so the cleared history never shows as unread.
    const [result] = await pool.execute(
        `UPDATE conversations
         SET buyer_deleted_at = CASE WHEN buyer_id = ? THEN NOW(3) ELSE buyer_deleted_at END,
             buyer_cleared_at = CASE WHEN buyer_id = ? THEN NOW(3) ELSE buyer_cleared_at END,
             buyer_cleared_message_id = CASE
                 WHEN buyer_id = ? THEN GREATEST(COALESCE(buyer_cleared_message_id, 0), COALESCE(last_message_id, 0))
                 ELSE buyer_cleared_message_id
             END,
             buyer_last_read_message_id = CASE
                 WHEN buyer_id = ? THEN GREATEST(COALESCE(buyer_last_read_message_id, 0), COALESCE(last_message_id, 0))
                 ELSE buyer_last_read_message_id
             END,
             buyer_last_read_at = CASE WHEN buyer_id = ? THEN NOW() ELSE buyer_last_read_at END,
             seller_deleted_at = CASE WHEN seller_id = ? THEN NOW(3) ELSE seller_deleted_at END,
             seller_cleared_at = CASE WHEN seller_id = ? THEN NOW(3) ELSE seller_cleared_at END,
             seller_cleared_message_id = CASE
                 WHEN seller_id = ? THEN GREATEST(COALESCE(seller_cleared_message_id, 0), COALESCE(last_message_id, 0))
                 ELSE seller_cleared_message_id
             END,
             seller_last_read_message_id = CASE
                 WHEN seller_id = ? THEN GREATEST(COALESCE(seller_last_read_message_id, 0), COALESCE(last_message_id, 0))
                 ELSE seller_last_read_message_id
             END,
             seller_last_read_at = CASE WHEN seller_id = ? THEN NOW() ELSE seller_last_read_at END
         WHERE id = ?`,
        [
            userId,
            userId,
            userId,
            userId,
            userId,
            userId,
            userId,
            userId,
            userId,
            userId,
            conversationId,
        ]
    );
    return result.affectedRows > 0;
};

/*
 * Shared SELECT for conversation list & detail.
 * Expects conversation filters to be appended by the caller.
 */
const CONVERSATION_SELECT = `
    SELECT
        c.*,
        l.title AS listing_title,
        l.price AS listing_price,
        l.currency AS listing_currency,
        l.status AS listing_status,
        (SELECT li.image_url
         FROM listing_images li
         WHERE li.listing_id = l.id
         ORDER BY li.is_primary DESC, li.display_order ASC, li.id ASC
         LIMIT 1) AS listing_primary_image,
        bu.name AS buyer_name,
        COALESCE(bp.avatar_url, bu.avatar_url) AS buyer_avatar_url,
        bu.last_active_at AS buyer_last_active_at,
        (bu.last_active_at IS NOT NULL AND bu.last_active_at >= DATE_SUB(NOW(), ${ACTIVE_NOW_WINDOW})) AS buyer_is_active_now,
        su.name AS seller_name,
        COALESCE(sp.avatar_url, su.avatar_url) AS seller_avatar_url,
        su.last_active_at AS seller_last_active_at,
        (su.last_active_at IS NOT NULL AND su.last_active_at >= DATE_SUB(NOW(), ${ACTIVE_NOW_WINDOW})) AS seller_is_active_now,
        lm.id AS last_message_id,
        lm.sender_id AS last_message_sender_id,
        lm.type AS last_message_type,
        lm.body AS last_message_body,
        lm.image_url AS last_message_image_url,
        lm.metadata AS last_message_metadata,
        lm.created_at AS last_message_created_at,
        d.id AS deal_id,
        d.status AS deal_status,
        d.final_price AS deal_final_price,
        d.currency AS deal_currency,
        d.marked_sold_at AS deal_marked_sold_at,
        d.buyer_confirmed_at AS deal_buyer_confirmed_at,
        d.declined_at AS deal_declined_at,
        d.decline_reason AS deal_decline_reason,
        d.review_dismissed_at AS deal_review_dismissed_at,
        r.id AS review_id,
        r.rating AS review_rating,
        r.review_text AS review_text,
        r.created_at AS review_created_at
    FROM conversations c
    INNER JOIN listings l ON l.id = c.listing_id
    INNER JOIN users bu ON bu.id = c.buyer_id
    LEFT JOIN user_profiles bp ON bp.user_id = c.buyer_id
    INNER JOIN users su ON su.id = c.seller_id
    LEFT JOIN user_profiles sp ON sp.user_id = c.seller_id
    LEFT JOIN messages lm ON lm.id = c.last_message_id
    LEFT JOIN deals d ON d.conversation_id = c.id
    LEFT JOIN user_reviews r ON r.deal_id = d.id
`;

const buildConversationFilters = ({ userId, tab = 'all', search = '' }) => {
    const conditions = ['(c.buyer_id = ? OR c.seller_id = ?)'];
    const params = [userId, userId];

    if (tab === 'buying') {
        conditions.push('c.buyer_id = ? AND c.buyer_deleted_at IS NULL');
        params.push(userId);
    } else if (tab === 'selling') {
        conditions.push('c.seller_id = ? AND c.seller_deleted_at IS NULL');
        params.push(userId);
    } else {
        conditions.push(
            '((c.buyer_id = ? AND c.buyer_deleted_at IS NULL) OR (c.seller_id = ? AND c.seller_deleted_at IS NULL))'
        );
        params.push(userId, userId);
    }

    if (search && search.trim()) {
        const pattern = `%${search.trim()}%`;
        conditions.push(
            '(IF(c.buyer_id = ?, su.name, bu.name) LIKE ? OR l.title LIKE ? OR lm.body LIKE ?)'
        );
        params.push(userId, pattern, pattern, pattern);
    }

    // Hide empty conversations (no messages) and conversations whose entire history
    // was cleared by this user. A conversation only appears once it has at least one
    // message newer than the user's own clear timestamp (for them).
    conditions.push(
        `EXISTS (
            SELECT 1
            FROM messages vm
            WHERE vm.conversation_id = c.id
              AND vm.id > COALESCE(
                  CASE WHEN c.buyer_id = ? THEN c.buyer_cleared_message_id ELSE c.seller_cleared_message_id END,
                  0
              )
        )`
    );
    params.push(userId);

    return { whereClause: `WHERE ${conditions.join(' AND ')}`, params };
};

export const listConversationsModel = async ({
    userId,
    tab = 'all',
    search = '',
    page = 1,
    limit = 20,
}) => {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const { whereClause, params } = buildConversationFilters({ userId, tab, search });

    const [countRows] = await pool.query(
        `SELECT COUNT(*) AS total
         FROM conversations c
         INNER JOIN listings l ON l.id = c.listing_id
         INNER JOIN users bu ON bu.id = c.buyer_id
         INNER JOIN users su ON su.id = c.seller_id
         LEFT JOIN messages lm ON lm.id = c.last_message_id
         ${whereClause}`,
        params
    );
    const total = Number(countRows[0]?.total || 0);

    const [rows] = await pool.query(
        `${CONVERSATION_SELECT}
         ${whereClause}
         ORDER BY COALESCE(c.last_message_at, c.created_at) DESC, c.id DESC
         LIMIT ? OFFSET ?`,
        [...params, limitNum, offset]
    );

    return {
        rows,
        total,
        pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            totalPages: Math.ceil(total / limitNum) || 1,
        },
    };
};

export const getConversationDetailRowModel = async (conversationId) => {
    const [rows] = await pool.query(
        `${CONVERSATION_SELECT}
         WHERE c.id = ?
         LIMIT 1`,
        [conversationId]
    );
    return rows[0] || null;
};

export const getUnreadCountsMapModel = async (conversationIds, userId) => {
    if (!conversationIds.length) return {};

    const [rows] = await pool.query(
        `SELECT
            c.id,
            (SELECT COUNT(*)
             FROM messages m
             WHERE m.conversation_id = c.id
               AND (m.sender_id IS NULL OR m.sender_id <> ?)
               AND m.id > CASE
                   WHEN c.buyer_id = ? THEN COALESCE(c.buyer_last_read_message_id, 0)
                   ELSE COALESCE(c.seller_last_read_message_id, 0)
               END) AS unread_count
         FROM conversations c
         WHERE c.id IN (?)`,
        [userId, userId, conversationIds]
    );

    const map = {};
    for (const row of rows) {
        map[Number(row.id)] = Number(row.unread_count || 0);
    }
    return map;
};

export const getConversationSummaryCountsModel = async (userId) => {
    const [countRows] = await pool.query(
        `SELECT
            COALESCE(SUM(CASE WHEN c.buyer_id = ? AND c.buyer_deleted_at IS NULL
                AND EXISTS (
                    SELECT 1 FROM messages m
                    WHERE m.conversation_id = c.id
                      AND m.id > COALESCE(c.buyer_cleared_message_id, 0)
                ) THEN 1 ELSE 0 END), 0) AS buying,
            COALESCE(SUM(CASE WHEN c.seller_id = ? AND c.seller_deleted_at IS NULL
                AND EXISTS (
                    SELECT 1 FROM messages m
                    WHERE m.conversation_id = c.id
                      AND m.id > COALESCE(c.seller_cleared_message_id, 0)
                ) THEN 1 ELSE 0 END), 0) AS selling
         FROM conversations c
         WHERE c.buyer_id = ? OR c.seller_id = ?`,
        [userId, userId, userId, userId]
    );

    const [unreadRows] = await pool.query(
        `SELECT
            COALESCE(SUM(CASE WHEN c.buyer_id = ? AND c.buyer_deleted_at IS NULL THEN 1 ELSE 0 END), 0) AS buying_unread,
            COALESCE(SUM(CASE WHEN c.seller_id = ? AND c.seller_deleted_at IS NULL THEN 1 ELSE 0 END), 0) AS selling_unread
         FROM conversations c
         INNER JOIN messages m ON m.conversation_id = c.id
         WHERE (c.buyer_id = ? OR c.seller_id = ?)
           AND (m.sender_id IS NULL OR m.sender_id <> ?)
           AND m.id > CASE
               WHEN c.buyer_id = ? THEN COALESCE(c.buyer_last_read_message_id, 0)
               ELSE COALESCE(c.seller_last_read_message_id, 0)
           END`,
        [userId, userId, userId, userId, userId, userId]
    );

    const buying = Number(countRows[0]?.buying || 0);
    const selling = Number(countRows[0]?.selling || 0);
    const buyingUnread = Number(unreadRows[0]?.buying_unread || 0);
    const sellingUnread = Number(unreadRows[0]?.selling_unread || 0);

    return {
        all: { total: buying + selling, unread: buyingUnread + sellingUnread },
        buying: { total: buying, unread: buyingUnread },
        selling: { total: selling, unread: sellingUnread },
    };
};

/* ---------------------------------- Messages --------------------------------- */

const MESSAGE_COLUMNS = `
    id,
    conversation_id,
    sender_id,
    type,
    body,
    image_url,
    metadata,
    created_at
`;

export const listMessagesModel = async (
    conversationId,
    { limit = 50, beforeId = null, clearedAfterId = 0 } = {}
) => {
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 50));
    const params = [conversationId];
    let filterClause = '';

    // Per-user clear cutoff: only messages newer than the id visible at clear time
    if (clearedAfterId) {
        filterClause += ' AND id > ?';
        params.push(Number(clearedAfterId));
    }

    if (beforeId) {
        filterClause += ' AND id < ?';
        params.push(Number(beforeId));
    }

    const [rows] = await pool.query(
        `SELECT ${MESSAGE_COLUMNS}
         FROM messages
         WHERE conversation_id = ? ${filterClause}
         ORDER BY id DESC
         LIMIT ?`,
        [...params, limitNum + 1]
    );

    const hasMore = rows.length > limitNum;
    return {
        rows: rows.slice(0, limitNum),
        hasMore,
    };
};

export const getMessageByIdModel = async (messageId, conn = pool) => {
    const [rows] = await conn.query(
        `SELECT ${MESSAGE_COLUMNS}
         FROM messages
         WHERE id = ?
         LIMIT 1`,
        [messageId]
    );
    return rows[0] || null;
};

/**
 * Insert a message and update conversation summary/read/deleted state atomically.
 * - senderId is null for system messages; actorId marks who performed the action.
 */
export const insertMessageModel = async (
    connection,
    {
        conversationId,
        senderId = null,
        type = 'text',
        body = null,
        imageUrl = null,
        metadata = null,
        actorId = null,
    }
) => {
    const actingUser = actorId ?? senderId ?? null;

    const [result] = await connection.execute(
        `INSERT INTO messages (conversation_id, sender_id, type, body, image_url, metadata)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
            conversationId,
            senderId,
            type,
            body,
            imageUrl,
            metadata ? JSON.stringify(metadata) : null,
        ]
    );
    const messageId = result.insertId;

    await connection.execute(
        `UPDATE conversations
         SET last_message_id = ?,
             last_message_at = NOW(),
             updated_at = NOW(),
             buyer_deleted_at = CASE WHEN buyer_id = ? THEN buyer_deleted_at ELSE NULL END,
             seller_deleted_at = CASE WHEN seller_id = ? THEN seller_deleted_at ELSE NULL END,
             buyer_last_read_message_id = CASE
                 WHEN buyer_id = ? THEN GREATEST(COALESCE(buyer_last_read_message_id, 0), ?)
                 ELSE buyer_last_read_message_id
             END,
             buyer_last_read_at = CASE
                 WHEN buyer_id = ? THEN NOW()
                 ELSE buyer_last_read_at
             END,
             seller_last_read_message_id = CASE
                 WHEN seller_id = ? THEN GREATEST(COALESCE(seller_last_read_message_id, 0), ?)
                 ELSE seller_last_read_message_id
             END,
             seller_last_read_at = CASE
                 WHEN seller_id = ? THEN NOW()
                 ELSE seller_last_read_at
             END
         WHERE id = ?`,
        [
            messageId,
            actingUser,
            actingUser,
            actingUser,
            messageId,
            actingUser,
            actingUser,
            messageId,
            actingUser,
            conversationId,
        ]
    );

    return getMessageByIdModel(messageId, connection);
};

export const markConversationReadModel = async (conversationId, userId) => {
    const [maxRows] = await pool.query(
        `SELECT COALESCE(MAX(id), 0) AS max_id
         FROM messages
         WHERE conversation_id = ?`,
        [conversationId]
    );
    const maxId = Number(maxRows[0]?.max_id || 0);

    await pool.execute(
        `UPDATE conversations
         SET buyer_last_read_message_id = CASE
                 WHEN buyer_id = ? THEN GREATEST(COALESCE(buyer_last_read_message_id, 0), ?)
                 ELSE buyer_last_read_message_id
             END,
             buyer_last_read_at = CASE WHEN buyer_id = ? THEN NOW() ELSE buyer_last_read_at END,
             seller_last_read_message_id = CASE
                 WHEN seller_id = ? THEN GREATEST(COALESCE(seller_last_read_message_id, 0), ?)
                 ELSE seller_last_read_message_id
             END,
             seller_last_read_at = CASE WHEN seller_id = ? THEN NOW() ELSE seller_last_read_at END
         WHERE id = ?`,
        [userId, maxId, userId, userId, maxId, userId, conversationId]
    );

    return maxId;
};

/* ----------------------------------- Blocks ---------------------------------- */

export const getBlockRelationsModel = async (userId, otherIds = []) => {
    const uniqueIds = [...new Set(otherIds.map(Number).filter(Boolean))];
    if (!uniqueIds.length) return [];

    const [rows] = await pool.query(
        `SELECT blocker_id, blocked_id
         FROM user_blocks
         WHERE (blocker_id = ? AND blocked_id IN (?))
            OR (blocked_id = ? AND blocker_id IN (?))`,
        [userId, uniqueIds, userId, uniqueIds]
    );
    return rows;
};

export const getBlockStatusModel = async (userId, otherUserId) => {
    const [rows] = await pool.query(
        `SELECT blocker_id, blocked_id
         FROM user_blocks
         WHERE (blocker_id = ? AND blocked_id = ?)
            OR (blocker_id = ? AND blocked_id = ?)
         LIMIT 2`,
        [userId, otherUserId, otherUserId, userId]
    );

    const status = {
        is_blocked_by_me: false,
        is_blocked_by_other: false,
    };
    for (const row of rows) {
        if (Number(row.blocker_id) === Number(userId)) status.is_blocked_by_me = true;
        if (Number(row.blocker_id) === Number(otherUserId)) status.is_blocked_by_other = true;
    }
    return status;
};

export const blockUserModel = async (blockerId, blockedId) => {
    await pool.execute(
        `INSERT IGNORE INTO user_blocks (blocker_id, blocked_id)
         VALUES (?, ?)`,
        [blockerId, blockedId]
    );
    return true;
};

export const unblockUserModel = async (blockerId, blockedId) => {
    const [result] = await pool.execute(
        `DELETE FROM user_blocks
         WHERE blocker_id = ? AND blocked_id = ?`,
        [blockerId, blockedId]
    );
    return result.affectedRows > 0;
};

export const listBlockedUsersModel = async (userId) => {
    const [rows] = await pool.query(
        `SELECT
            ub.blocked_id AS user_id,
            ub.created_at AS blocked_at,
            u.name,
            COALESCE(up.avatar_url, u.avatar_url) AS avatar_url
         FROM user_blocks ub
         INNER JOIN users u ON u.id = ub.blocked_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         WHERE ub.blocker_id = ?
         ORDER BY ub.created_at DESC, ub.id DESC`,
        [userId]
    );
    return rows;
};
