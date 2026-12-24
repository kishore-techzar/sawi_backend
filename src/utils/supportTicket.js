/**
 * Approved Support Ticket statuses (PCC-43) and related helpers.
 *
 * Flow: open -> in_progress -> resolved -> closed
 * Closed is terminal: a closed ticket cannot be reopened or edited.
 */
export const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
export const TICKET_FILTER_STATUSES = ['all', ...TICKET_STATUSES];
export const TICKET_DECISIONS = ['reinstate', 'keep_suspended'];
export const CLOSED_TICKET_STATUS = 'closed';

export const TICKET_STATUS_LABELS = {
    open: 'Open',
    in_progress: 'In Progress',
    resolved: 'Resolved',
    closed: 'Closed',
};

export const isTicketStatus = (value) => TICKET_STATUSES.includes(value);

/**
 * Builds a human-friendly, stable ticket reference from the ticket row id.
 * Example: TKT-2026-000042
 */
export const buildTicketReference = (ticketId, date = new Date()) => {
    const year = new Date(date).getFullYear();
    return `TKT-${year}-${String(ticketId).padStart(6, '0')}`;
};

export const DEFAULT_TICKET_SUBJECT = 'Account reinstatement appeal';
