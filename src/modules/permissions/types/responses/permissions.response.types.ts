export type PermissionModuleResponse = {
    id: number;
    slug: string;
    name: string;
    description: string | null;
    sortOrder: number;
    active: boolean;
    createdAt: string;
    updatedAt: string;
};

export type DeletePermissionModuleResponse = {
    message: string;
};

export type PermissionDepartmentResponse = {
    id: number;
    slug: string;
    name: string;
};

export type PermissionUserAccessResponse = {
    id: number;
    name: string;
    accessLevel: AccessLevel;
};

export type PermissionUserResponse = {
    id: number;
    username: string;
    avatar: string | null;
    createdAt: string;
    departmentAccesses: PermissionUserAccessResponse[];
    moduleAccesses: PermissionUserAccessResponse[];
};

export type PermissionAccessOptionsResponse = {
    departments: PermissionDepartmentResponse[];
    modules: PermissionModuleResponse[];
};
import type { AccessLevel } from '@prisma/client';
