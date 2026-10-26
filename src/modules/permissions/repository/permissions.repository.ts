import type { AppModule, AppRole, Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddPermissionModuleRequest,
    AddPermissionRoleRequest,
    GetPermissionModulesQuery,
    PatchPermissionModuleRequest,
    PatchPermissionRoleRequest,
} from '../types/requests/permissions.request.types.js';

const roleInclude = {
    moduleAccesses: {
        include: { module: { select: { id: true, name: true } } },
        orderBy: { moduleId: 'asc' },
    },
} satisfies Prisma.AppRoleInclude;

const userAccessInclude = {
    role: { select: { id: true, slug: true, name: true } },
    departmentAccesses: {
        include: { department: { select: { id: true, name: true } } },
        orderBy: { departmentId: 'asc' },
    },
} satisfies Prisma.AppUserInclude;

export type PermissionRoleWithAccess = Prisma.AppRoleGetPayload<{ include: typeof roleInclude }>;
export type PermissionUserWithAccess = Prisma.AppUserGetPayload<{ include: typeof userAccessInclude }>;

export class PermissionsRepository {
    async findModules(query: GetPermissionModulesQuery): Promise<AppModule[]> {
        return prisma.appModule.findMany({ where: { active: query.active }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] });
    }

    async findModuleById(id: number): Promise<AppModule | null> { return prisma.appModule.findUnique({ where: { id } }); }
    async findModuleBySlug(slug: string): Promise<AppModule | null> { return prisma.appModule.findUnique({ where: { slug } }); }

    async createModule(data: AddPermissionModuleRequest): Promise<AppModule> {
        return prisma.appModule.create({ data: { slug: data.slug, name: data.name, description: data.description || null, sortOrder: data.sortOrder ?? 0, active: data.active ?? true } });
    }

    async updateModule(id: number, data: PatchPermissionModuleRequest): Promise<AppModule> { return prisma.appModule.update({ where: { id }, data }); }

    async deactivateModule(id: number, data: PatchPermissionModuleRequest = {}): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            const roleIds = await transaction.roleModuleAccess.findMany({ where: { moduleId: id }, select: { roleId: true } });
            await transaction.appUser.updateMany({ where: { roleId: { in: roleIds.map(({ roleId }) => roleId) } }, data: { accessVersion: { increment: 1 } } });
            await transaction.roleModuleAccess.deleteMany({ where: { moduleId: id } });
            await transaction.appModule.update({ where: { id }, data: { ...data, active: false } });
        });
    }

    async findRoles(): Promise<PermissionRoleWithAccess[]> { return prisma.appRole.findMany({ orderBy: { name: 'asc' }, include: roleInclude }); }
    async findRoleById(id: number): Promise<PermissionRoleWithAccess | null> { return prisma.appRole.findUnique({ where: { id }, include: roleInclude }); }
    async findRoleBySlug(slug: string): Promise<AppRole | null> { return prisma.appRole.findUnique({ where: { slug } }); }

    async createRole(data: AddPermissionRoleRequest): Promise<PermissionRoleWithAccess> {
        return prisma.appRole.create({ data: { slug: data.slug, name: data.name, description: data.description || null, moduleAccesses: { create: data.moduleAccesses } }, include: roleInclude });
    }

    async updateRole(id: number, data: PatchPermissionRoleRequest): Promise<PermissionRoleWithAccess> {
        return prisma.$transaction(async (transaction) => {
            const role = await transaction.appRole.update({
                where: { id },
                data: {
                    slug: data.slug,
                    name: data.name,
                    description: data.description,
                    ...(data.moduleAccesses ? { moduleAccesses: { deleteMany: {}, create: data.moduleAccesses } } : {}),
                },
                include: roleInclude,
            });
            await transaction.appUser.updateMany({ where: { roleId: id }, data: { accessVersion: { increment: 1 } } });
            return role;
        });
    }

    async deleteRole(id: number): Promise<void> { await prisma.appRole.delete({ where: { id } }); }
    async countUsersWithRole(id: number): Promise<number> { return prisma.appUser.count({ where: { roleId: id } }); }

    async findUsers(): Promise<PermissionUserWithAccess[]> { return prisma.appUser.findMany({ orderBy: { username: 'asc' }, include: userAccessInclude }); }
    async findUserById(id: number): Promise<PermissionUserWithAccess | null> { return prisma.appUser.findUnique({ where: { id }, include: userAccessInclude }); }
    async findUserByUsername(username: string): Promise<{ id: number } | null> { return prisma.appUser.findUnique({ where: { username }, select: { id: true } }); }

    async findAccessOptions(): Promise<{ departments: { id: number; slug: string; name: string; color: string | null }[]; modules: AppModule[]; roles: AppRole[] }> {
        const [departments, modules, roles] = await Promise.all([
            prisma.department.findMany({ where: { active: 1 }, select: { id: true, slug: true, name: true, color: true }, orderBy: { name: 'asc' } }),
            this.findModules({ active: true }),
            prisma.appRole.findMany({ orderBy: { name: 'asc' } }),
        ]);
        return { departments, modules, roles };
    }

    async createUser(data: { username: string; passwordHash: string; roleId: number; departmentAccesses: { departmentId: number }[] }): Promise<PermissionUserWithAccess> {
        return prisma.appUser.create({ data: { username: data.username, passwordHash: data.passwordHash, department: null, roleId: data.roleId, departmentAccesses: { create: data.departmentAccesses } }, include: userAccessInclude });
    }

    async updateUser(id: number, data: { username?: string; roleId: number; departmentAccesses: { departmentId: number }[] }): Promise<PermissionUserWithAccess> {
        return prisma.appUser.update({ where: { id }, data: { username: data.username, roleId: data.roleId, accessVersion: { increment: 1 }, departmentAccesses: { deleteMany: {}, create: data.departmentAccesses } }, include: userAccessInclude });
    }

    async updateUserPassword(id: number, passwordHash: string): Promise<void> { await prisma.appUser.update({ where: { id }, data: { passwordHash, accessVersion: { increment: 1 } } }); }
    async deleteUser(id: number): Promise<void> { await prisma.appUser.delete({ where: { id } }); }
}
