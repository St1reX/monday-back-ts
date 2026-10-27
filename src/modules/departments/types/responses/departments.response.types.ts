export type DepartmentResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
    color: string | null;
    active: boolean;
    autoCreatePrintJobForShortage: boolean;
    createdAt: string;
    updatedAt: string;
};

export type DepartmentSettingsResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
    color: string | null;
    active: boolean;
    notificationRecipientUserId: number | null;
    notificationRecipient: { id: number; username: string } | null;
    defaultPrintClientId: number | null;
    defaultPrintClient: { id: number; name: string } | null;
    overrideShortageQuantityWithMoq: boolean;
    autoCreatePrintJobForShortage: boolean;
    updatedAt: string;
};

export type DepartmentSettingsOptionsResponse = {
    departments: DepartmentSettingsResponse[];
    notificationRecipients: Array<{ id: number; username: string }>;
    printClients: Array<{ id: number; name: string }>;
};

export type DeleteDepartmentResponse = {
    message: string;
};
