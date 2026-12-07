import type { UserWithAccess } from '../repository/auth.repository.js';

export function makeUser(overrides: Partial<UserWithAccess> = {}): UserWithAccess {
    const date = new Date('2026-01-01T10:00:00.000Z');

    return {
        id: 1,
        username: 'jan',
        passwordHash: 'stored-password-hash',
        accessVersion: 3,
        roleId: 2,
        department: null,
        avatar: '/avatar.png',
        createdAt: date,
        departmentAccesses: [{
            userId: 1,
            departmentId: 4,
            createdAt: date,
            updatedAt: date,
            department: { id: 4, slug: 'production', name: 'Produkcja' },
        }],
        role: {
            id: 2,
            slug: 'operator',
            name: 'Operator',
            description: null,
            createdAt: date,
            updatedAt: date,
            moduleAccesses: [{
                id: 5,
                roleId: 2,
                moduleId: 6,
                accessLevel: 'write',
                createdAt: date,
                updatedAt: date,
                module: { id: 6, slug: 'products', name: 'Produkty' },
            }],
        },
        ...overrides,
    };
}

export const credentials = { username: 'jan', password: 'TestPassword123!' };
export const passwordChange = { currentPassword: 'OldPassword123!', newPassword: 'NewPassword123!' };
