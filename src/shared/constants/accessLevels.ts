import { AccessLevel } from '@prisma/client';

export { AccessLevel as accessLevels };
export type { AccessLevel };

const accessRank: Record<AccessLevel, number> = {
    read: 1,
    write: 2,
    manage: 3,
};

export function hasRequiredAccessLevel(actual: AccessLevel, required: AccessLevel): boolean {
    return accessRank[actual] >= accessRank[required];
}
