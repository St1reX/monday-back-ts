import type { AccessLevel } from '../shared/constants/accessLevels.js';

export type DepartmentAccess = {
    departmentId: number;
    departmentSlug: string;
    departmentName: string;
};

export type ModuleAccess = {
    moduleId: number;
    moduleSlug: string;
    moduleName: string;
    accessLevel: AccessLevel;
};

export type AppUserAccess = {
    departments: DepartmentAccess[];
    modules: ModuleAccess[];
};

export type AppUserRole = {
    id: number;
    slug: string;
    name: string;
};

export type AppUser = {
    id: number;
    username: string;
    avatar: string | null;
    accessVersion: number;
    role: AppUserRole | null;
    access: AppUserAccess;
};
