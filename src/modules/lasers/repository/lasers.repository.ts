import type { Laser } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { AddLaserRequest, PatchLaserRequest } from '../types/lasers.request.types.js';

export class LasersRepository {
    async findLasers(): Promise<Laser[]> {
        return prisma.laser.findMany({
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    async findLaserById(id: number): Promise<Laser | null> {
        return prisma.laser.findUnique({
            where: { id },
        });
    }

    async findLaserByName(name: string): Promise<Laser | null> {
        return prisma.laser.findUnique({
            where: { name },
        });
    }

    async createLaser(data: AddLaserRequest): Promise<Laser> {
        return prisma.laser.create({
            data: {
                name: data.name,
                description: data.description || null,
                active: data.active ?? true,
                sortOrder: data.sortOrder ?? 0,
            },
        });
    }

    async updateLaser(id: number, data: PatchLaserRequest): Promise<Laser> {
        return prisma.laser.update({
            where: { id },
            data,
        });
    }

    async deactivateLaser(id: number): Promise<void> {
        await prisma.laser.update({
            where: { id },
            data: { active: false },
        });
    }
}
