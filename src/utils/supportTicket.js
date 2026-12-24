export const TICKET_STATUSES = ['open', 'viewed', 'resolved', 'closed'];
export const TICKET_DECISION_STATUSES = ['reinstated', 'kept_suspended'];
export const TICKET_FILTER_STATUSES = [
    'all',
    ...TICKET_STATUSES,
    ...TICKET_DECISION_STATUSES,
];
export const TICKET_DECISIONS = ['reinstate', 'keep_suspended'];
export const CLOSED_TICKET_STATUS = 'closed';

export const TICKET_STATUS_LABELS = {
    open: 'Open',
    viewed: 'Viewed',
    resolved: 'Resolved',
    closed: 'Closed',
    reinstated: 'Reinstated',
    kept_suspended: 'Kept Suspended',
};

export const isTicketStatus = (value) => TICKET_STATUSES.includes(value);

export const buildTicketReference = (ticketId, date = new Date()) => {
    const year = new Date(date).getFullYear();
    return `TKT-${year}-${String(ticketId).padStart(6, '0')}`;
};

export const DEFAULT_TICKET_SUBJECT = 'Account reinstatement appeal';
