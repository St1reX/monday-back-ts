import { accessLevels } from '../../modules/auth/types/appUser.types.js';
import type { AccessLevel } from '../../modules/auth/types/appUser.types.js';

const accessRank: Record<AccessLevel, number> = Object.fromEntries(
    accessLevels.map((level, index) => [level, index + 1]),
) as Record<AccessLevel, number>;

export function hasRequiredAccessLevel(actual: AccessLevel, required: AccessLevel): boolean {
    return accessRank[actual] >= accessRank[required];
}
