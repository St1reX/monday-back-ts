import { statusScopes } from '../../statuses/constants/statuses.const.js';

export const shortageStatusScope = statusScopes.shortage;

export const shortageSourceCodes = {
    browserApp: 'browser app',
    mobileApp: 'mobile app',
} as const;

export type ShortageSourceCode = (typeof shortageSourceCodes)[keyof typeof shortageSourceCodes];

export const recentShortageDuplicateWindowHours = 12;
export const recentShortageDuplicateWindowMs = recentShortageDuplicateWindowHours * 60 * 60 * 1000;
