import { randomUUID } from 'crypto';
import pool from '../config/database.js';
import {
    DEFAULT_TICKET_SUBJECT,
    CLOSED_TICKET_STATUS,
    TICKET_STATUSES,
    TICKET_FILTER_STATUSES,
    TICKET_DECISION_STATUSES,
    buildTicketReference,
} from '../utils/supportTicket.js';

const VALID_STATUS_SET = new Set(TICKET_STATUSES);
const VALID_FILTER_SET = new Set(TICKET_FILTER_STATUSES);
const DECISION_STATUS_SET = new Set(TICKET_DECISION_STATUSES);

const insertHistory = async (
    connection,
    { ticketId, adminId = null, action, fromStatus = null, toStatus = null, note = null }
) => {
    await connection.execute(
        `INSERT INTO support_ticket_history
            (ticket_id, admin_id, action, from_status, to_status, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [ticketId, adminId, action, fromStatus, toStatus, note]
    );
};

export const insertSupportTicketWithConnection = async (
    connection,
    { userId, subject = DEFAULT_TICKET_SUBJECT, queryDescription, legacyRequestId = null }
) => {
    const [result] = await connection.execute(
        `INSERT INTO support_tickets
            (ticket_reference, user_id, subject, query_description, status, legacy_request_id)
         VALUES (?, ?, ?, ?, 'open', ?)`,
        [`PENDING-${randomUUID()}`, userId, subject, queryDescription, legacyRequestId]
    );

    const ticketId = result.insertId;
    const ticketReference = buildTicketReference(ticketId);

    await connection.execute(
        'UPDATE support_tickets SET ticket_reference = ? WHERE id = ?',
        [ticketReference, ticketId]
    );

    await insertHistory(connection, {
        ticketId,
        action: 'created',
        toStatus: 'open',
        note: 'Support ticket raised by suspended user.',
    });

    return { id: ticketId, ticket_reference: ticketReference };
};

export const listSupportTicketsModel = async ({
    search = '',
    status = 'all',
    sortBy = 'newest',
    page = 1,
    limit = 10,
}) => {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const offset = (pageNum - 1) * limitNum;

    const searchConditions = [];
    const searchParams = [];

    if (search && search.trim()) {
        const pattern = `%${search.trim()}%`;
        searchConditions.push(
            '(st.ticket_reference LIKE ? OR u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)'
        );
        searchParams.push(pattern, pattern, pattern, pattern);
    }

    const searchWhere = searchConditions.length > 0 ? `WHERE ${searchConditions.join(' AND ')}` : '';

    const safeStatus = VALID_FILTER_SET.has(status) ? status : 'all';
    const listConditions = [...searchConditions];
    const listParams = [...searchParams];

    if (DECISION_STATUS_SET.has(safeStatus)) {
        listConditions.push("st.status = 'closed' AND st.decision = ?");
        listParams.push(safeStatus);
    } else if (safeStatus === 'closed') {
        listConditions.push("st.status = 'closed' AND st.decision IS NULL");
    } else if (safeStatus !== 'all') {
        listConditions.push('st.status = ?');
        listParams.push(safeStatus);
    }

    const listWhere = listConditions.length > 0 ? `WHERE ${listConditions.join(' AND ')}` : '';
    const order = sortBy === 'oldest' ? 'ASC' : 'DESC';

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM support_tickets st
         INNER JOIN users u ON u.id = st.user_id
         ${listWhere}`,
        listParams
    );
    const total = Number(countRows[0]?.total || 0);

    const [statusCountRows] = await pool.execute(
        `SELECT
            COUNT(*) AS all_count,
            SUM(CASE WHEN st.status = 'open' THEN 1 ELSE 0 END) AS open_count,
            SUM(CASE WHEN st.status = 'viewed' THEN 1 ELSE 0 END) AS viewed_count,
            SUM(CASE WHEN st.status = 'resolved' THEN 1 ELSE 0 END) AS resolved_count,
            SUM(CASE WHEN st.status = 'closed' AND st.decision = 'reinstated' THEN 1 ELSE 0 END) AS reinstated_count,
            SUM(CASE WHEN st.status = 'closed' AND st.decision = 'kept_suspended' THEN 1 ELSE 0 END) AS kept_suspended_count,
            SUM(CASE WHEN st.status = 'closed' AND st.decision IS NULL THEN 1 ELSE 0 END) AS closed_count
         FROM support_tickets st
         INNER JOIN users u ON u.id = st.user_id
         ${searchWhere}`,
        searchParams
    );

    const [rows] = await pool.execute(
        `SELECT
            st.id,
            st.ticket_reference,
            st.user_id,
            st.subject,
            st.status,
            st.decision,
            st.resolved_at,
            st.closed_at,
            st.created_at,
            st.updated_at,
            u.name AS user_name,
            u.email AS user_email,
            u.phone AS user_phone,
            COALESCE(up.avatar_url, u.avatar_url) AS user_avatar,
            u.status AS user_status,
            u.suspension_reason AS suspension_reason
         FROM support_tickets st
         INNER JOIN users u ON u.id = st.user_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         ${listWhere}
         ORDER BY st.created_at ${order}, st.id ${order}
         LIMIT ? OFFSET ?`,
        [...listParams, String(limitNum), String(offset)]
    );

    const statusCounts = statusCountRows[0] || {};

    return {
        tickets: rows,
        counts: {
            all: Number(statusCounts.all_count || 0),
            open: Number(statusCounts.open_count || 0),
            viewed: Number(statusCounts.viewed_count || 0),
            resolved: Number(statusCounts.resolved_count || 0),
            reinstated: Number(statusCounts.reinstated_count || 0),
            kept_suspended: Number(statusCounts.kept_suspended_count || 0),
            closed: Number(statusCounts.closed_count || 0),
        },
        pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            totalPages: Math.ceil(total / limitNum) || 1,
        },
    };
};

export const getSupportTicketByIdModel = async (ticketId) => {
    const [rows] = await pool.execute(
        `SELECT
            st.id,
            st.ticket_reference,
            st.user_id,
            st.subject,
            st.query_description,
            st.status,
            st.decision,
            st.resolution_note,
            st.closed_by,
            st.resolved_at,
            st.closed_at,
            st.legacy_request_id,
            st.created_at,
            st.updated_at,
            u.name AS user_name,
            u.email AS user_email,
            u.phone AS user_phone,
            COALESCE(up.avatar_url, u.avatar_url) AS user_avatar,
            u.status AS user_status,
            u.suspension_reason,
            u.suspended_at,
            u.suspended_by,
            u.created_at AS user_joined_at,
            cb.name AS closed_by_name
         FROM support_tickets st
         INNER JOIN users u ON u.id = st.user_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN admins cb ON cb.id = st.closed_by
         WHERE st.id = ?
         LIMIT 1`,
        [ticketId]
    );

    if (rows.length === 0) return null;

    const [history] = await pool.execute(
        `SELECT
            h.id,
            h.action,
            h.from_status,
            h.to_status,
            h.note,
            h.admin_id,
            h.created_at,
            a.name AS admin_name,
            a.email AS admin_email
         FROM support_ticket_history h
         LEFT JOIN admins a ON a.id = h.admin_id
         WHERE h.ticket_id = ?
         ORDER BY h.created_at ASC, h.id ASC`,
        [ticketId]
    );

    const row = rows[0];

    return {
        ...row,
        user: {
            id: row.user_id,
            name: row.user_name,
            email: row.user_email,
            phone: row.user_phone,
            avatar_url: row.user_avatar,
            status: row.user_status,
            suspension_reason: row.suspension_reason,
            suspended_at: row.suspended_at,
            suspended_by: row.suspended_by,
            joined_at: row.user_joined_at,
        },
        history,
    };
};

export const markSupportTicketViewedModel = async ({ ticketId, adminId = null }) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT id, status FROM support_tickets WHERE id = ? FOR UPDATE`,
            [ticketId]
        );
        const ticket = rows[0];
        if (!ticket || ticket.status !== 'open') {
            await connection.rollback();
            return false;
        }

        await connection.execute(
            `UPDATE support_tickets
             SET status = 'viewed', updated_at = NOW()
             WHERE id = ?`,
            [ticketId]
        );

        await insertHistory(connection, {
            ticketId,
            adminId,
            action: 'viewed',
            fromStatus: 'open',
            toStatus: 'viewed',
            note: 'Ticket opened and viewed by admin.',
        });

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const updateSupportTicketModel = async ({ ticketId, status, note, adminId }) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT id, status, legacy_request_id
             FROM support_tickets
             WHERE id = ?
             FOR UPDATE`,
            [ticketId]
        );

        const ticket = rows[0];
        if (!ticket) {
            await connection.rollback();
            return { error: 'TICKET_NOT_FOUND', message: 'Support ticket not found' };
        }

        if (ticket.status === CLOSED_TICKET_STATUS) {
            await connection.rollback();
            return {
                error: 'TICKET_CLOSED',
                message: 'Closed tickets cannot be updated or reopened',
            };
        }

        const newStatus = status || ticket.status;
        if (!VALID_STATUS_SET.has(newStatus)) {
            await connection.rollback();
            return { error: 'INVALID_TICKET_STATUS', message: 'Invalid ticket status' };
        }

        const cleanNote = note?.trim() || null;
        const statusChanged = newStatus !== ticket.status;
        const isResolved = newStatus === 'resolved';
        const isClosed = newStatus === CLOSED_TICKET_STATUS;

        if ((isResolved || isClosed) && !cleanNote) {
            await connection.rollback();
            return {
                error: 'RESOLUTION_NOTE_REQUIRED',
                message: 'A resolution note is required when resolving or closing a ticket',
            };
        }

        const fields = ['status = ?', 'updated_at = NOW()'];
        const params = [newStatus];

        if (statusChanged && isResolved) {
            fields.push('resolved_at = NOW()', 'resolution_note = ?');
            params.push(cleanNote);
        } else if (statusChanged && isClosed) {
            fields.push(
                'closed_at = NOW()',
                'closed_by = ?',
                'resolved_at = COALESCE(resolved_at, NOW())',
                'resolution_note = ?'
            );
            params.push(adminId, cleanNote);
        } else if (statusChanged) {
            fields.push('resolved_at = NULL', 'resolution_note = NULL');
        }

        params.push(ticketId);
        await connection.execute(
            `UPDATE support_tickets SET ${fields.join(', ')} WHERE id = ?`,
            params
        );

        let action = 'note_added';
        if (statusChanged) {
            if (isResolved) action = 'resolved';
            else if (isClosed) action = 'closed';
            else action = 'status_changed';
        }

        await insertHistory(connection, {
            ticketId,
            adminId,
            action,
            fromStatus: ticket.status,
            toStatus: newStatus,
            note: cleanNote,
        });

        if (statusChanged && isClosed && ticket.legacy_request_id) {
            await connection.execute(
                `UPDATE user_reinstate_requests
                 SET status = 'rejected', admin_id = ?, admin_note = ?, reviewed_at = NOW()
                 WHERE id = ? AND status = 'pending'`,
                [adminId, cleanNote, ticket.legacy_request_id]
            );
        }

        await connection.commit();
        return {
            success: true,
            ticketId: Number(ticketId),
            status: newStatus,
            legacyRequestId: ticket.legacy_request_id,
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const decideSupportTicketModel = async ({ ticketId, decision, note, adminId }) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT
                st.id,
                st.ticket_reference,
                st.status,
                st.user_id,
                st.legacy_request_id,
                u.name AS user_name,
                u.email AS user_email,
                u.status AS user_status
             FROM support_tickets st
             INNER JOIN users u ON u.id = st.user_id
             WHERE st.id = ?
             FOR UPDATE`,
            [ticketId]
        );

        const ticket = rows[0];
        if (!ticket) {
            await connection.rollback();
            return { error: 'TICKET_NOT_FOUND', statusCode: 404, message: 'Support ticket not found' };
        }

        if (ticket.status === CLOSED_TICKET_STATUS) {
            await connection.rollback();
            return {
                error: 'TICKET_CLOSED',
                statusCode: 409,
                message: 'This ticket is already closed and cannot be decided again',
            };
        }

        const isReinstate = decision === 'reinstate';
        const alreadyActive = isReinstate && ticket.user_status !== 'suspended';
        const ticketDecision = isReinstate ? 'reinstated' : 'kept_suspended';
        const resolutionNote =
            note?.trim() ||
            (isReinstate
                ? alreadyActive
                    ? 'Appeal approved. Account was already reinstated; ticket closed as reinstated.'
                    : 'Appeal approved. Account reinstated and listings are visible again.'
                : 'Appeal reviewed. Account remains suspended.');

        if (isReinstate && !alreadyActive) {
            await connection.execute(
                `UPDATE users
                 SET status = 'active',
                     suspended_at = NULL,
                     suspended_by = NULL,
                     suspension_reason = NULL,
                     token_version = token_version + 1
                 WHERE id = ?`,
                [ticket.user_id]
            );
        }

        await connection.execute(
            `UPDATE support_tickets
             SET status = 'closed',
                 decision = ?,
                 resolution_note = ?,
                 resolved_at = COALESCE(resolved_at, NOW()),
                 closed_at = NOW(),
                 closed_by = ?,
                 updated_at = NOW()
             WHERE id = ?`,
            [ticketDecision, resolutionNote, adminId, ticketId]
        );

        await insertHistory(connection, {
            ticketId,
            adminId,
            action: isReinstate ? 'reinstated' : 'kept_suspended',
            fromStatus: ticket.status,
            toStatus: 'closed',
            note: resolutionNote,
        });

        if (ticket.legacy_request_id) {
            await connection.execute(
                `UPDATE user_reinstate_requests
                 SET status = ?, admin_id = ?, admin_note = ?, reviewed_at = NOW()
                 WHERE id = ?`,
                [isReinstate ? 'approved' : 'rejected', adminId, resolutionNote, ticket.legacy_request_id]
            );
        }

        await connection.commit();

        return {
            success: true,
            ticketId: Number(ticketId),
            ticketReference: ticket.ticket_reference,
            userId: ticket.user_id,
            userName: ticket.user_name,
            userEmail: ticket.user_email,
            decision: ticketDecision,
            resolutionNote,
            previousStatus: ticket.status,
            noticeRequired: isReinstate,
            alreadyActive,
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const addSupportTicketHistoryModel = async ({
    ticketId,
    adminId = null,
    action,
    fromStatus = null,
    toStatus = null,
    note = null,
}) => {
    await pool.execute(
        `INSERT INTO support_ticket_history
            (ticket_id, admin_id, action, from_status, to_status, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [ticketId, adminId, action, fromStatus, toStatus, note]
    );
};
