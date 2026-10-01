export type EmailRecipient = string | string[];

export type DepartmentOrderReadyTemplateData = {
    departmentName: string;
    departmentOrderNumber: string;
    warehouseOrderNumber: string;
    warehouseOrderUrl: string;
};

export type DepartmentOrderReadyEmailInput = DepartmentOrderReadyTemplateData & {
    to: EmailRecipient;
};
