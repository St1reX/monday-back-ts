export const shortageStatusScope = 'shortage';

export const shortageStatusCodes = {
    todo: 'TODO',
    promised: 'PROMISED',
    cut: 'CUT',
    done: 'DONE',
    archived: 'ARCHIVED',
} as const;

export const shortageSourceCodes = {
    browserApp: 'browser app',
    mobileApp: 'mobile app',
} as const;

export type ShortageSourceCode = (typeof shortageSourceCodes)[keyof typeof shortageSourceCodes];

export const recentShortageDuplicateWindowHours = 12;
export const recentShortageDuplicateWindowMs = recentShortageDuplicateWindowHours * 60 * 60 * 1000;
