import type { SheetRollMachine } from '@prisma/client';

export type AddRollRequest = {
    number: string;
    receivedDate: Date;
    weight: number;
    width: number;
    thickness: number;
    grade?: string | null;
    hardness: number;
    laserId: number;
};

export type PatchRollRequest = Partial<AddRollRequest>;

export type InstallRollRequest = {
    machine: SheetRollMachine;
    installDate: string;
    isPartial: boolean;
    partialWeight?: number;
};
