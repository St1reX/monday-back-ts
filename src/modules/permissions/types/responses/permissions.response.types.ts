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
    color: string | null;
};

import type { AccessLevel } from '@prisma/client';

export type PermissionAccessResponse = {
    id: number;
    name: string;
    accessLevel: AccessLevel;
};

export type PermissionDepartmentAccessResponse = {
    id: number;
    name: string;
};

export type PermissionUserResponse = {
    id: number;
    username: string;
    avatar: string | null;
    createdAt: string;
    role: PermissionRoleSummaryResponse | null;
    departmentAccesses: PermissionDepartmentAccessResponse[];
};

export type PermissionRoleSummaryResponse = {
    id: number;
    slug: string;
    name: string;
};

export type PermissionRoleResponse = PermissionRoleSummaryResponse & {
    description: string | null;
    moduleAccesses: PermissionAccessResponse[];
    createdAt: string;
    updatedAt: string;
};

export type PermissionAccessOptionsResponse = {
    departments: PermissionDepartmentResponse[];
    modules: PermissionModuleResponse[];
    roles: PermissionRoleSummaryResponse[];
};
