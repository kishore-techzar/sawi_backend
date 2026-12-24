import { z } from 'zod';
import {
    TICKET_STATUSES,
    TICKET_FILTER_STATUSES,
    TICKET_DECISIONS,
} from '../utils/supportTicket.js';

const ticketIdParamsSchema = z.object({
    id: z.coerce
        .number({ invalid_type_error: 'Ticket ID must be a numeric value' })
        .int('Ticket ID must be an integer')
        .positive('Ticket ID must be a positive number'),
});

/**
 * GET /api/v1/admin/support-tickets
 */
export const listSupportTicketsSchema = z.object({
    query: z.object({
        search: z.string().trim().max(100, 'Search must not exceed 100 characters').optional().default(''),
        status: z.enum(TICKET_FILTER_STATUSES).optional().default('all'),
        sort_by: z.enum(['newest', 'oldest']).optional().default('newest'),
        page: z.coerce.number().int().positive().optional(),
        limit: z.coerce.number().int().positive().max(100).optional(),
    }),
});

/**
 * GET /api/v1/admin/support-tickets/:id
 */
export const supportTicketIdSchema = z.object({
    params: ticketIdParamsSchema,
});

/**
 * PATCH /api/v1/admin/support-tickets/:id
 * Status and/or handling note. A resolution note is mandatory when resolving or closing.
 */
export const updateSupportTicketSchema = z.object({
    params: ticketIdParamsSchema,
    body: z
        .object({
            status: z.enum(TICKET_STATUSES, {
                errorMap: () => ({ message: `Status must be one of: ${TICKET_STATUSES.join(', ')}` }),
            }).optional(),
            note: z
                .string()
                .trim()
                .max(2000, 'Note must not exceed 2000 characters')
                .optional(),
        })
        .superRefine((data, ctx) => {
            const hasStatus = data.status !== undefined;
            const hasNote = Boolean(data.note);

            if (!hasStatus && !hasNote) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['note'],
                    message: 'Provide a new status or a handling note',
                });
                return;
            }

            if ((data.status === 'resolved' || data.status === 'closed') && !hasNote) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['note'],
                    message: 'A resolution note is required when resolving or closing a ticket',
                });
            }
        }),
});

/**
 * POST /api/v1/admin/support-tickets/:id/decision
 */
export const decideSupportTicketSchema = z.object({
    params: ticketIdParamsSchema,
    body: z.object({
        decision: z.enum(TICKET_DECISIONS, {
            errorMap: () => ({ message: 'Decision must be either "reinstate" or "keep_suspended"' }),
        }),
        note: z
            .string()
            .trim()
            .max(2000, 'Note must not exceed 2000 characters')
            .optional(),
    }),
});
