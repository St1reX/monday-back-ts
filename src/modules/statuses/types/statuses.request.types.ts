export type AddStatusRequest = {
    scope: string;
    code: string;
    label: string;
    color?: string | null;
    icon?: string | null;
    sortOrder?: number;
    isDefault?: boolean;
    isTerminal?: boolean;
    active?: boolean;
    departmentId?: number | null;
};

export type PatchStatusRequest = Partial<AddStatusRequest>;

export type GetStatusesQuery = {
    scope?: string;
    departmentId?: number | null;
    active?: boolean;
};
