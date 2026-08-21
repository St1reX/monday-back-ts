export type GetDepartmentsQuery = {
    active: boolean;
};

export type AddDepartmentRequest = {
    slug: string;
    name: string;
    shortcut?: string | null;
    active?: boolean;
};

export type PatchDepartmentRequest = Partial<AddDepartmentRequest>;
