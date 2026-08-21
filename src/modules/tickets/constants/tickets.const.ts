export const ticketStatusScope = 'ticket';

export const ticketStatusCodes = {
    new: 'new',
    inProgress: 'in_progress',
    resolved: 'resolved',
    closed: 'closed',
} as const;

export type TicketStatusCode = typeof ticketStatusCodes[keyof typeof ticketStatusCodes];
