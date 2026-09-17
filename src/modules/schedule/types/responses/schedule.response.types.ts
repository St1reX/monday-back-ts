export type ScheduleDepartmentResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
};

export type ScheduleEntryResponse = {
    id: number;
    departmentId: number;
    departmentSlug: string;
    departmentName: string;
    workDate: string;
    machineName: string;
    personName: string;
    timeMinutes: number;
    start: string;
    end: string;
    createdAt: string;
    updatedAt: string;
};

export type DeleteScheduleEntryResponse = {
    message: string;
};
