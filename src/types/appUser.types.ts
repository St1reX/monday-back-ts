import type { AccessLevel } from '../shared/constants/accessLevels.js';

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
    accessLevel: AccessLevel;
};

export type AppUserAccess = {
    departments: DepartmentAccess[];
    modules: ModuleAccess[];
};

export type AppUser = {
    id: number;
    username: string;
    avatar: string | null;
    accessVersion: number;
    access: AppUserAccess;
};
