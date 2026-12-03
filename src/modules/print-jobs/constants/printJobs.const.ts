import { statusScopes } from '../../statuses/constants/statuses.const.js';

export const printJobStatusScope = statusScopes.print_job;

export const printJobStatusCodes = {
    pending: 'PENDING',
    claimed: 'CLAIMED',
    completed: 'COMPLETED',
    failed: 'FAILED',
} as const;

export { PrintSize as printSizes } from '@prisma/client';
