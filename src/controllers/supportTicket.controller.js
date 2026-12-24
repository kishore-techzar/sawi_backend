import { sendSuccess } from '../utils/response.js';
import { AppError } from '../utils/AppError.js';
import {
    listSupportTicketsModel,
    getSupportTicketByIdModel,
    updateSupportTicketModel,
    decideSupportTicketModel,
    addSupportTicketHistoryModel,
} from '../models/supportTicket.model.js';
import { sendReinstatementEmail, sendKeepSuspendedEmail } from '../services/email.service.js';

const getPermissionFlags = (admin) => {
    const permissions = admin?.permissions || [];
    return {
        can_manage: permissions.includes('support_ticket.manage'),
        can_reinstate: permissions.includes('user.reinstate'),
    };
};

const withPermissionFlags = (ticket, admin) => ({
    ...ticket,
    permissions: getPermissionFlags(admin),
});

/**
 * GET /api/v1/admin/support-tickets
 * Lists support tickets with search, status filter, sorting and pagination.
 */
export const getSupportTickets = async (req, res, next) => {
    try {
        const { search = '', status = 'all', sort_by = 'newest' } = req.query;
        const { page, limit } = req.pagination;

        const result = await listSupportTicketsModel({
            search,
            status,
            sortBy: sort_by,
            page,
            limit,
        });

        return sendSuccess(res, result, 'Support tickets retrieved successfully', 200);
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/v1/admin/support-tickets/:id
 * Returns full ticket details, user information, suspension reason and history.
 */
export const getSupportTicketById = async (req, res, next) => {
    try {
        const ticket = await getSupportTicketByIdModel(req.params.id);
        if (!ticket) {
            throw new AppError(404, 'TICKET_NOT_FOUND', 'Support ticket not found');
        }

        return sendSuccess(
            res,
            withPermissionFlags(ticket, req.admin),
            'Support ticket retrieved successfully',
            200
        );
    } catch (error) {
        next(error);
    }
};

/**
 * PATCH /api/v1/admin/support-tickets/:id
 * Updates the ticket status and records a handling / resolution note.
 */
export const updateSupportTicket = async (req, res, next) => {
    try {
        const { status, note } = req.body || {};

        const result = await updateSupportTicketModel({
            ticketId: Number(req.params.id),
            status,
            note,
            adminId: req.admin.id,
        });

        if (result.error) {
            const statusCode =
                result.error === 'TICKET_NOT_FOUND'
                    ? 404
                    : result.error === 'TICKET_CLOSED'
                        ? 409
                        : 400;
            throw new AppError(statusCode, result.error, result.message);
        }

        const ticket = withPermissionFlags(
            await getSupportTicketByIdModel(req.params.id),
            req.admin
        );

        const message =
            result.status === 'closed'
                ? 'Ticket status updated and ticket closed'
                : result.status === 'resolved'
                    ? 'Ticket resolved and resolution recorded'
                    : 'Ticket updated successfully';

        return sendSuccess(res, ticket, message, 200);
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/v1/admin/support-tickets/:id/decision
 * Final appeal decision: reinstate the account or keep it suspended.
 * Reinstating additionally requires the Reinstate Users permission.
 */
export const decideSupportTicket = async (req, res, next) => {
    try {
        const { decision, note } = req.body || {};
        const ticketId = Number(req.params.id);

        const { can_reinstate } = getPermissionFlags(req.admin);
        if (decision === 'reinstate' && !can_reinstate) {
            throw new AppError(
                403,
                'REINSTATEMENT_FORBIDDEN',
                'Reinstate Users permission is required to reinstate an account'
            );
        }
        if (decision === 'keep_suspended' && !String(note || '').trim()) {
            throw new AppError(
                400,
                'DECISION_REASON_REQUIRED',
                'A reason is required when keeping the account suspended'
            );
        }

        const result = await decideSupportTicketModel({
            ticketId,
            decision,
            note,
            adminId: req.admin.id,
        });

        if (result.error) {
            throw new AppError(
                result.statusCode || 400,
                result.error,
                result.message
            );
        }

        let noticeSent = null;
        const isReinstatement = Boolean(result.noticeRequired);
        const isKeptSuspended = result.decision === 'kept_suspended';

        if (isReinstatement || isKeptSuspended) {
            try {
                if (isReinstatement) {
                    await sendReinstatementEmail({
                        to: result.userEmail,
                        userName: result.userName,
                        ticketReference: result.ticketReference,
                    });
                } else {
                    await sendKeepSuspendedEmail({
                        to: result.userEmail,
                        userName: result.userName,
                        ticketReference: result.ticketReference,
                        reason: result.resolutionNote,
                    });
                }
                noticeSent = true;
                await addSupportTicketHistoryModel({
                    ticketId,
                    adminId: req.admin.id,
                    action: isReinstatement
                        ? 'reinstatement_notice_sent'
                        : 'suspension_notice_sent',
                    fromStatus: 'closed',
                    toStatus: 'closed',
                    note: isReinstatement
                        ? `Reinstatement notice sent to ${result.userEmail}.`
                        : `Decision email sent to ${result.userEmail}.`,
                });
            } catch {
                noticeSent = false;
                await addSupportTicketHistoryModel({
                    ticketId,
                    adminId: req.admin.id,
                    action: isReinstatement
                        ? 'reinstatement_notice_failed'
                        : 'suspension_notice_failed',
                    fromStatus: 'closed',
                    toStatus: 'closed',
                    note: isReinstatement
                        ? `Reinstatement notice could not be sent to ${result.userEmail}.`
                        : `Decision email could not be sent to ${result.userEmail}.`,
                });
            }
        }

        const ticket = await getSupportTicketByIdModel(ticketId);
        if (!ticket) {
            throw new AppError(404, 'TICKET_NOT_FOUND', 'Support ticket not found');
        }

        const data = {
            ...withPermissionFlags(ticket, req.admin),
            notice_sent: noticeSent,
        };

        let message;
        if (decision === 'reinstate') {
            message = noticeSent
                ? 'Account reinstated, listings are visible and the reinstatement notice was sent'
                : 'Account reinstated and ticket closed, but the reinstatement notice could not be sent';
        } else {
            message = noticeSent
                ? 'Ticket closed. The account remains suspended and the decision email was sent'
                : 'Ticket closed. The account remains suspended, but the decision email could not be sent';
        }

        return sendSuccess(res, data, message, 200);
    } catch (error) {
        next(error);
    }
};
