import type { AppModule } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddPermissionModuleRequest,
    GetPermissionModulesQuery,
    PatchPermissionModuleRequest,
} from '../types/permissions.request.types.js';

export class PermissionsRepository {
    async findModules(query: GetPermissionModulesQuery): Promise<AppModule[]> {
        return prisma.appModule.findMany({
            where: {
                active: query.active,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findModuleById(id: number): Promise<AppModule | null> {
        return prisma.appModule.findUnique({
            where: { id },
        });
    }

    async findModuleBySlug(slug: string): Promise<AppModule | null> {
        return prisma.appModule.findUnique({
            where: { slug },
        });
    }

    async createModule(data: AddPermissionModuleRequest): Promise<AppModule> {
        return prisma.appModule.create({
            data: {
                slug: data.slug,
                name: data.name,
                description: data.description || null,
                sortOrder: data.sortOrder ?? 0,
                active: data.active ?? true,
            },
        });
    }

    async updateModule(id: number, data: PatchPermissionModuleRequest): Promise<AppModule> {
        return prisma.appModule.update({
            where: { id },
            data,
        });
    }

    async deactivateModule(id: number): Promise<void> {
        await prisma.appModule.update({
            where: { id },
            data: { active: false },
        });
    }
}
