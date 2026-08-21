export type GetPermissionModulesQuery = {
    active: boolean;
};

export type AddPermissionModuleRequest = {
    slug: string;
    name: string;
    description?: string | null;
    sortOrder?: number;
    active?: boolean;
};

export type PatchPermissionModuleRequest = Partial<AddPermissionModuleRequest>;
