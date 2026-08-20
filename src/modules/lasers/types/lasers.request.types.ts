export type AddLaserRequest = {
    name: string;
    description?: string | null;
    active?: boolean;
    sortOrder?: number;
};

export type PatchLaserRequest = Partial<AddLaserRequest>;
