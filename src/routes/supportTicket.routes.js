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
    resendDecisionNotice,
} from '../controllers/supportTicket.controller.js';

const router = express.Router();

router.use(authenticateAdmin);

const canAccessTickets = requirePermission(['support_ticket.view', 'support_ticket.manage']);

// GET /api/v1/admin/support-tickets

router.get('/', canAccessTickets, validate(listSupportTicketsSchema), getSupportTickets);

// GET /api/v1/admin/support-tickets/:id

router.get('/:id', canAccessTickets, validate(supportTicketIdSchema), getSupportTicketById);

// PATCH /api/v1/admin/support-tickets/:id

router.patch('/:id', requirePermission('support_ticket.manage'), validate(updateSupportTicketSchema), updateSupportTicket);

// POST /api/v1/admin/support-tickets/:id/decision

router.post('/:id/decision', requirePermission('support_ticket.manage'), validate(decideSupportTicketSchema), decideSupportTicket);

// POST /api/v1/admin/support-tickets/:id/resend-notice

router.post('/:id/resend-notice', requirePermission('support_ticket.manage'), validate(supportTicketIdSchema), resendDecisionNotice);

export default router;
