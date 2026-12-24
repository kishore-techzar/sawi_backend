import express from 'express';
import { authenticateAdmin } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { validate } from '../middleware/validate.js';
import {
    listSupportTicketsSchema,
    supportTicketIdSchema,
    updateSupportTicketSchema,
    decideSupportTicketSchema,
} from '../validators/supportTicket.validator.js';
import {
    getSupportTickets,
    getSupportTicketById,
    updateSupportTicket,
    decideSupportTicket,
} from '../controllers/supportTicket.controller.js';

const router = express.Router();

router.use(authenticateAdmin);

const canAccessTickets = requirePermission([
    'support_ticket.view',
    'support_ticket.manage',
]);

/**
 * @route   GET /api/v1/admin/support-tickets
 * @desc    List support tickets with status filter, search, sort and pagination
 * @access  Private (Permission: support_ticket.view or support_ticket.manage)
 */
router.get(
    '/',
    canAccessTickets,
    validate(listSupportTicketsSchema),
    getSupportTickets
);

/**
 * @route   GET /api/v1/admin/support-tickets/:id
 * @desc    Ticket details, user info, query, suspension reason and history
 * @access  Private (Permission: support_ticket.view or support_ticket.manage)
 */
router.get(
    '/:id',
    canAccessTickets,
    validate(supportTicketIdSchema),
    getSupportTicketById
);

/**
 * @route   PATCH /api/v1/admin/support-tickets/:id
 * @desc    Update ticket status and record handling / resolution notes
 * @access  Private (Permission: support_ticket.manage)
 */
router.patch(
    '/:id',
    requirePermission('support_ticket.manage'),
    validate(updateSupportTicketSchema),
    updateSupportTicket
);

/**
 * @route   POST /api/v1/admin/support-tickets/:id/decision
 * @desc    Reinstate the user or keep them suspended, closing the ticket
 * @access  Private (Permission: support_ticket.manage; reinstate also needs user.reinstate)
 */
router.post(
    '/:id/decision',
    requirePermission('support_ticket.manage'),
    validate(decideSupportTicketSchema),
    decideSupportTicket
);

export default router;
