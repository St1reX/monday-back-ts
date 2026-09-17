import type { AccessLevel, AppModule, Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddPermissionModuleRequest,
    GetPermissionModulesQuery,
    PatchPermissionModuleRequest,
} from '../types/requests/permissions.request.types.js';

const userAccessInclude = {
    departmentAccesses: {
        include: { department: { select: { id: true, name: true } } },
        orderBy: { departmentId: 'asc' },
    },
    moduleAccesses: {
        include: { module: { select: { id: true, name: true } } },
        orderBy: { moduleId: 'asc' },
    },
} satisfies Prisma.AppUserInclude;

export type PermissionUserWithAccess = Prisma.AppUserGetPayload<{ include: typeof userAccessInclude }>;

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

    async deactivateModule(id: number, data: PatchPermissionModuleRequest = {}): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            await transaction.appUser.updateMany({
                where: { moduleAccesses: { some: { moduleId: id } } },
                data: { accessVersion: { increment: 1 } },
            });
            await transaction.userModuleAccess.deleteMany({ where: { moduleId: id } });
            await transaction.appModule.update({
                where: { id },
                data: { ...data, active: false },
            });
        });
    }

    async findUsers(): Promise<PermissionUserWithAccess[]> {
        return prisma.appUser.findMany({ orderBy: { username: 'asc' }, include: userAccessInclude });
    }

    async findUserById(id: number): Promise<PermissionUserWithAccess | null> {
        return prisma.appUser.findUnique({ where: { id }, include: userAccessInclude });
    }

    async findUserByUsername(username: string): Promise<{ id: number } | null> {
        return prisma.appUser.findUnique({ where: { username }, select: { id: true } });
    }

    async findAccessOptions(): Promise<{ departments: { id: number; slug: string; name: string }[]; modules: AppModule[] }> {
        const [departments, modules] = await Promise.all([
            prisma.department.findMany({ where: { active: 1 }, select: { id: true, slug: true, name: true }, orderBy: { name: 'asc' } }),
            this.findModules({ active: true }),
        ]);
        return { departments, modules };
    }

    async createUser(data: { username: string; passwordHash: string; departmentAccesses: { departmentId: number; accessLevel: AccessLevel }[]; moduleAccesses: { moduleId: number; accessLevel: AccessLevel }[] }): Promise<PermissionUserWithAccess> {
        return prisma.appUser.create({
            data: {
                username: data.username,
                passwordHash: data.passwordHash,
                department: null,
                departmentAccesses: { create: data.departmentAccesses },
                moduleAccesses: { create: data.moduleAccesses },
            },
            include: userAccessInclude,
        });
    }

    async updateUser(id: number, data: { username?: string; departmentAccesses: { departmentId: number; accessLevel: AccessLevel }[]; moduleAccesses: { moduleId: number; accessLevel: AccessLevel }[] }): Promise<PermissionUserWithAccess> {
        return prisma.appUser.update({
            where: { id },
            data: {
                username: data.username,
                accessVersion: { increment: 1 },
                departmentAccesses: { deleteMany: {}, create: data.departmentAccesses },
                moduleAccesses: { deleteMany: {}, create: data.moduleAccesses },
            },
            include: userAccessInclude,
        });
    }

    async updateUserPassword(id: number, passwordHash: string): Promise<void> {
        await prisma.appUser.update({
            where: { id },
            data: { passwordHash, accessVersion: { increment: 1 } },
        });
    }

    async deleteUser(id: number): Promise<void> {
        await prisma.appUser.delete({ where: { id } });
    }
}
