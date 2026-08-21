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
