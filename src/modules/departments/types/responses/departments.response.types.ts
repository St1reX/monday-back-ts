export type DepartmentResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
    active: boolean;
    createdAt: string;
    updatedAt: string;
};

export type DepartmentSettingsResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
    active: boolean;
    supervisorUserId: number | null;
    supervisor: { id: number; username: string } | null;
    defaultPrintClientId: number | null;
    defaultPrintClient: { id: number; name: string } | null;
    overrideShortageQuantityWithMoq: boolean;
    autoCreatePrintJobForShortage: boolean;
    updatedAt: string;
};

export type DepartmentSettingsOptionsResponse = {
    departments: DepartmentSettingsResponse[];
    supervisors: Array<{ id: number; username: string }>;
    printClients: Array<{ id: number; name: string }>;
};

export type DeleteDepartmentResponse = {
    message: string;
};
