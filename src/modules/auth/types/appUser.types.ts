import type { Prisma } from '@prisma/client';

export const accessLevels = ['read', 'write', 'manage'] as const;

export const userAccessInclude = {
    departmentAccesses: {
        include: {
            department: {
                select: {
                    id: true,
                    slug: true,
                    name: true,
                },
            },
        },
        orderBy: { departmentId: 'asc' },
    },
    moduleAccesses: {
        include: {
            module: {
                select: {
                    id: true,
                    slug: true,
                    name: true,
                },
            },
            department: {
                select: {
                    id: true,
                    slug: true,
                    name: true,
                },
            },
        },
        orderBy: [{ moduleId: 'asc' }, { scopeKey: 'asc' }],
    },
} satisfies Prisma.AppUserInclude;

export type AccessLevel = 'read' | 'write' | 'manage';

export type UserWithAccess = Prisma.AppUserGetPayload<{
    include: typeof userAccessInclude;
}>;

export type DepartmentAccess = {
    departmentId: number;
    departmentSlug: string;
    departmentName: string;
    accessLevel: AccessLevel;
};

export type ModuleAccess = {
    moduleId: number;
    moduleSlug: string;
    moduleName: string;
    departmentId: number | null;
    departmentSlug: string | null;
    departmentName: string | null;
    scopeKey: string;
    accessLevel: AccessLevel;
};

export type AppUserAccess = {
    departments: DepartmentAccess[];
    modules: ModuleAccess[];
};

export type AppUser = {
    id: number;
    username: string;
    department: string | null;
    avatar: string | null;
    access: AppUserAccess;
};
