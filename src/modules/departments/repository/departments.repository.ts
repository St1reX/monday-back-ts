import type { Department } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddDepartmentRequest,
    GetDepartmentsQuery,
    PatchDepartmentRequest,
} from '../types/requests/departments.request.types.js';

export class DepartmentsRepository {
    async findDepartments(query: GetDepartmentsQuery): Promise<Department[]> {
        return prisma.department.findMany({
            where: {
                active: query.active ? 1 : 0,
            },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
        });
    }

    async findDepartmentById(id: number): Promise<Department | null> {
        return prisma.department.findUnique({
            where: { id },
        });
    }

    async findDepartmentBySlug(slug: string): Promise<Department | null> {
        return prisma.department.findUnique({
            where: { slug },
        });
    }

    async createDepartment(data: AddDepartmentRequest): Promise<Department> {
        return prisma.department.create({
            data: {
                slug: data.slug,
                name: data.name,
                shortcut: data.shortcut || null,
                active: data.active === false ? 0 : 1,
            },
        });
    }

    async updateDepartment(id: number, data: PatchDepartmentRequest): Promise<Department> {
        return prisma.department.update({
            where: { id },
            data: {
                slug: data.slug,
                name: data.name,
                shortcut: data.shortcut,
                active: data.active === undefined ? undefined : data.active ? 1 : 0,
            },
        });
    }

    async deactivateDepartment(id: number): Promise<void> {
        await prisma.department.update({
            where: { id },
            data: { active: 0 },
        });
    }
}
