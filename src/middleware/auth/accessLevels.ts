import type { AccessLevel } from '../../modules/auth/types/appUser.types.js';

const accessRank: Record<AccessLevel, number> = {
    read: 1,
    write: 2,
    manage: 3,
};

export function hasRequiredAccessLevel(actual: AccessLevel, required: AccessLevel): boolean {
    return accessRank[actual] >= accessRank[required];
}
