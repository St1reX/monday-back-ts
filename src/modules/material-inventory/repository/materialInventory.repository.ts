import { type Prisma, MachineType } from '@prisma/client';

import { prisma } from '../../../config/prisma.js';
import type {
    AddRollRequest,
    PatchRollRequest,
} from '../types/requests/materialInventory.request.types.js';

const sheetRollInclude = {
    assignedMachine: true,
    installedMachine: true,
} satisfies Prisma.SheetRollInclude;

export type SheetRollWithMachines = Prisma.SheetRollGetPayload<{
    include: typeof sheetRollInclude;
}>;

export class MaterialInventoryRepository {
    async findRolls(archived: boolean): Promise<SheetRollWithMachines[]> {
        return prisma.sheetRoll.findMany({
            where: {
                archivedAt: archived ? { not: null } : null,
            },
            include: sheetRollInclude,
            orderBy: [{ assignedMachine: { name: 'asc' } }, { id: 'asc' }],
        });
    }

    async findRollById(id: number): Promise<SheetRollWithMachines | null> {
        return prisma.sheetRoll.findUnique({
            where: { id },
            include: sheetRollInclude,
        });
    }

    async createRoll(data: AddRollRequest & { assignedMachineId: number }): Promise<SheetRollWithMachines> {
        return prisma.sheetRoll.create({
            data: {
                ...data,
                grade: data.grade || null,
            },
            include: sheetRollInclude,
        });
    }

    async updateRoll(id: number, data: PatchRollRequest): Promise<SheetRollWithMachines> {
        return prisma.sheetRoll.update({
            where: { id },
            data,
            include: sheetRollInclude,
        });
    }

    async deleteRoll(id: number): Promise<void> {
        await prisma.sheetRoll.delete({
            where: { id },
        });
    }

    async archiveRoll(id: number): Promise<SheetRollWithMachines> {
        return prisma.sheetRoll.update({
            where: { id },
            data: { archivedAt: new Date() },
            include: sheetRollInclude,
        });
    }

    async unarchiveRoll(id: number): Promise<SheetRollWithMachines> {
        return prisma.sheetRoll.update({
            where: { id },
            data: { archivedAt: null },
            include: sheetRollInclude,
        });
    }

    async updateDocument(
        id: number,
        document: { documentPath: string | null; documentOriginalName: string | null },
    ): Promise<SheetRollWithMachines> {
        return prisma.sheetRoll.update({
            where: { id },
            data: document,
            include: sheetRollInclude,
        });
    }

    async installRoll(id: number, data: {
        installedMachineId: number;
        installDate: string;
        installedAt: Date;
        partialInstall: boolean;
        originalWeightBeforePartial: number | null;
    }): Promise<SheetRollWithMachines> {
        return prisma.sheetRoll.update({
            where: { id, installedMachineId: null, archivedAt: null },
            data,
            include: sheetRollInclude,
        });
    }

    async installRollPartially(input: {
        sourceRollId: number;
        sourceWeight: number;
        installedRoll: Omit<AddRollRequest, 'assignedMachineId'> & {
            grade: string | null;
            assignedMachineId: number;
            installedMachineId: number;
            installDate: string;
            installedAt: Date;
            partialInstall: boolean;
            originalWeightBeforePartial: number;
        };
    }): Promise<SheetRollWithMachines> {
        return prisma.$transaction(async (tx) => {
            await tx.sheetRoll.update({
                where: { id: input.sourceRollId, installedMachineId: null, archivedAt: null, weight: input.installedRoll.originalWeightBeforePartial },
                data: { weight: input.sourceWeight },
            });

            return tx.sheetRoll.create({
                data: input.installedRoll,
                include: sheetRollInclude,
            });
        });
    }

    async activeMachineExists(id: number): Promise<boolean> {
        const machine = await prisma.machine.findFirst({
            where: { id, active: true },
            select: { id: true },
        });

        return Boolean(machine);
    }

    async findActiveLaserByName(name: string): Promise<{ id: number } | null> {
        return prisma.machine.findFirst({
            where: { name, active: true, type: MachineType.LASER },
            select: { id: true },
        });
    }
}
