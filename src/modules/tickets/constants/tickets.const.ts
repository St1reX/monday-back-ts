import { statusScopes } from '../../statuses/constants/statuses.const.js';

export const ticketStatusScope = statusScopes.ticket;

export const ticketStatusCodes = {
    new: 'new',
    inProgress: 'in_progress',
    resolved: 'resolved',
    closed: 'closed',
} as const;
