import type { SheetRollMachine } from '@prisma/client';

export type MaterialRollResponse = {
    id: number;
    number: string;
    receivedDate: string;
    weight: number;
    width: number;
    thickness: number;
    grade: string | null;
    hardness: number;
    installDate: string | null;
    machine: SheetRollMachine | null;
    installedAt: string | null;
    partialInstall: boolean;
    originalWeightBeforePartial: number | null;
    documentPath: string | null;
    documentOriginalName: string | null;
    archivedAt: string | null;
    laserId: number;
    laserName: string;
    laserColor: string | null;
};

export type DeleteRollResponse = {
    message: string;
};
