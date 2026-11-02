import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { CreateUserData } from '../types/auth.types.js';
import type { AppUser } from '../../../types/appUser.types.js';

const userAccessInclude = {
    departmentAccesses: {
        include: {
            department: {
                select: {
                    id: true,
                    slug: true,
                    name: true,
                },
            },
        },
        orderBy: { departmentId: 'asc' },
    },
    role: {
        include: {
            moduleAccesses: {
                where: { module: { active: true } },
                include: {
                    module: {
                        select: {
                            id: true,
                            slug: true,
                            name: true,
                        },
                    },
                },
                orderBy: { moduleId: 'asc' },
            },
        },
    },
} satisfies Prisma.AppUserInclude;

export type UserWithAccess = Prisma.AppUserGetPayload<{
    include: typeof userAccessInclude;
}>;

export class AuthRepository {
    async invalidateUserSessions(userId: number): Promise<boolean> {
        const { count } = await prisma.appUser.updateMany({
            where: { id: userId },
            data: { accessVersion: { increment: 1 } },
        });
        return count > 0;
    }

    async findSessionUsersByIds(ids: number[]): Promise<Pick<AppUser, 'id' | 'username' | 'accessVersion'>[]> {
        return prisma.appUser.findMany({
            where: { id: { in: ids } },
            select: { id: true, username: true, accessVersion: true },
        });
    }

    async invalidateAllSessions(): Promise<void> {
        await prisma.appUser.updateMany({
            data: { accessVersion: { increment: 1 } },
        });
    }

    async findUserByUsername(username: string): Promise<UserWithAccess | null> {
        return prisma.appUser.findUnique({
            where: { username },
            include: userAccessInclude,
        });
    }

    async findUserById(id: number): Promise<UserWithAccess | null> {
        return prisma.appUser.findUnique({
            where: { id },
            include: userAccessInclude,
        });
    }

    async findUserIdByUsername(username: string): Promise<{ id: number } | null> {
        return prisma.appUser.findUnique({
            where: { username },
            select: { id: true },
        });
    }

    async updatePasswordHash(userId: number, passwordHash: string): Promise<void> {
        await prisma.appUser.update({
            where: { id: userId },
            data: { passwordHash, accessVersion: { increment: 1 } },
        });
    }

    async createUser(data: CreateUserData): Promise<UserWithAccess> {
        return prisma.appUser.create({
            data: {
                username: data.username,
                passwordHash: data.passwordHash,
            },
            include: userAccessInclude,
        });
    }
}
