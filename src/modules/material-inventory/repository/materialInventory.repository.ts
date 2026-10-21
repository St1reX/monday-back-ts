import type { Prisma, SheetRollMachine } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { AddRollRequest, PatchRollRequest } from '../types/requests/materialInventory.request.types.js';

const sheetRollInclude = {
    laser: true,
} satisfies Prisma.SheetRollInclude;

export type SheetRollWithLaser = Prisma.SheetRollGetPayload<{
    include: typeof sheetRollInclude;
}>;

export class MaterialInventoryRepository {
    async findRolls(archived: boolean): Promise<SheetRollWithLaser[]> {
        return prisma.sheetRoll.findMany({
            where: {
                archivedAt: archived ? { not: null } : null,
            },
            include: sheetRollInclude,
            orderBy: [{ laser: { name: 'asc' } }, { id: 'asc' }],
        });
    }

    async findRollById(id: number): Promise<SheetRollWithLaser | null> {
        return prisma.sheetRoll.findUnique({
            where: { id },
            include: sheetRollInclude,
        });
    }

    async createRoll(data: AddRollRequest & { laserId: number }): Promise<SheetRollWithLaser> {
        return prisma.sheetRoll.create({
            data: {
                ...data,
                grade: data.grade || null,
            },
            include: sheetRollInclude,
        });
    }

    async updateRoll(id: number, data: PatchRollRequest): Promise<SheetRollWithLaser> {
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

    async archiveRoll(id: number): Promise<SheetRollWithLaser> {
        return prisma.sheetRoll.update({
            where: { id },
            data: { archivedAt: new Date() },
            include: sheetRollInclude,
        });
    }

    async unarchiveRoll(id: number): Promise<SheetRollWithLaser> {
        return prisma.sheetRoll.update({
            where: { id },
            data: { archivedAt: null },
            include: sheetRollInclude,
        });
    }

    async updateDocument(
        id: number,
        document: { documentPath: string | null; documentOriginalName: string | null },
    ): Promise<SheetRollWithLaser> {
        return prisma.sheetRoll.update({
            where: { id },
            data: document,
            include: sheetRollInclude,
        });
    }

    async installRoll(id: number, data: {
        machine: SheetRollMachine;
        installDate: string;
        installedAt: Date;
        partialInstall: boolean;
        originalWeightBeforePartial: number | null;
    }): Promise<SheetRollWithLaser> {
        return prisma.sheetRoll.update({
            where: { id },
            data,
            include: sheetRollInclude,
        });
    }

    async installRollPartially(input: {
        sourceRollId: number;
        sourceWeight: number;
        installedRoll: Omit<AddRollRequest, 'laserId'> & {
            grade: string | null;
            laserId: number;
            machine: SheetRollMachine;
            installDate: string;
            installedAt: Date;
            partialInstall: boolean;
            originalWeightBeforePartial: number;
        };
    }): Promise<SheetRollWithLaser> {
        return prisma.$transaction(async (tx) => {
            const { laserId, ...installedRollData } = input.installedRoll;

            await tx.sheetRoll.update({
                where: { id: input.sourceRollId },
                data: { weight: input.sourceWeight },
            });

            return tx.sheetRoll.create({
                data: {
                    ...installedRollData,
                    laser: { connect: { id: laserId } },
                },
                include: sheetRollInclude,
            });
        });
    }

    async laserExists(laserId: number): Promise<boolean> {
        const laser = await prisma.laser.findUnique({
            where: { id: laserId },
            select: { id: true },
        });

        return Boolean(laser);
    }

    async findActiveLaserByName(name: string): Promise<{ id: number } | null> {
        return prisma.laser.findFirst({
            where: { name, active: true },
            select: { id: true },
        });
    }
}
