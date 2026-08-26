import type { Department, Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';

const scheduleEntryInclude = {
    department: true,
} satisfies Prisma.ProductionScheduleEntryInclude;

export type ScheduleEntryWithDepartment = Prisma.ProductionScheduleEntryGetPayload<{
    include: typeof scheduleEntryInclude;
}>;

export type CreateScheduleEntryData = {
    departmentId: number;
    workDate: Date;
    machineName: string;
    personName: string;
    sortOrder: number;
};

export type UpdateScheduleEntryData = Partial<CreateScheduleEntryData>;

export type FindScheduleEntriesQuery = {
    departmentSlug?: string;
    from?: Date;
    to?: Date;
};

export class ScheduleRepository {
    async findAccessibleDepartments(departmentSlugs?: string[]): Promise<Department[]> {
        return prisma.department.findMany({
            where: {
                active: 1,
                slug: departmentSlugs ? { in: departmentSlugs } : undefined,
            },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
        });
    }

    async findDepartmentBySlug(slug: string): Promise<Department | null> {
        return prisma.department.findUnique({
            where: { slug },
        });
    }

    async findEntries(query: FindScheduleEntriesQuery): Promise<ScheduleEntryWithDepartment[]> {
        return prisma.productionScheduleEntry.findMany({
            where: {
                department: query.departmentSlug
                    ? { slug: query.departmentSlug }
                    : undefined,
                workDate: {
                    gte: query.from,
                    lte: query.to,
                },
            },
            include: scheduleEntryInclude,
            orderBy: [
                { workDate: 'asc' },
                { sortOrder: 'asc' },
                { machineName: 'asc' },
                { id: 'asc' },
            ],
        });
    }

    async findEntryById(id: number): Promise<ScheduleEntryWithDepartment | null> {
        return prisma.productionScheduleEntry.findUnique({
            where: { id },
            include: scheduleEntryInclude,
        });
    }

    async createEntry(data: CreateScheduleEntryData): Promise<ScheduleEntryWithDepartment> {
        return prisma.productionScheduleEntry.create({
            data,
            include: scheduleEntryInclude,
        });
    }

    async updateEntry(
        id: number,
        data: UpdateScheduleEntryData,
    ): Promise<ScheduleEntryWithDepartment> {
        return prisma.productionScheduleEntry.update({
            where: { id },
            data,
            include: scheduleEntryInclude,
        });
    }

    async deleteEntry(id: number): Promise<void> {
        await prisma.productionScheduleEntry.delete({
            where: { id },
        });
    }
}
