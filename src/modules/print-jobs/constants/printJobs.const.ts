export const printJobStatusScope = 'print_job';

export const printJobStatusCodes = {
    pending: 'PENDING',
    claimed: 'CLAIMED',
    completed: 'COMPLETED',
    failed: 'FAILED',
} as const;

export const printSizes = {
    small: 'small',
    medium: 'medium',
    large: 'large',
} as const;
