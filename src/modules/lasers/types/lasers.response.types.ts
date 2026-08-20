export type LaserResponse = {
    id: number;
    name: string;
    description: string | null;
    active: boolean;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
};

export type DeleteLaserResponse = {
    message: string;
};
