import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { CreateUserData } from '../types/auth.types.js';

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
    moduleAccesses: {
        include: {
            module: {
                select: {
                    id: true,
                    slug: true,
                    name: true,
                },
            },
            department: {
                select: {
                    id: true,
                    slug: true,
                    name: true,
                },
            },
        },
        orderBy: [{ moduleId: 'asc' }, { departmentId: 'asc' }],
    },
} satisfies Prisma.AppUserInclude;

export type UserWithAccess = Prisma.AppUserGetPayload<{
    include: typeof userAccessInclude;
}>;

export class AuthRepository {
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
            data: { passwordHash },
        });
    }

    async createUser(data: CreateUserData): Promise<UserWithAccess> {
        return prisma.appUser.create({
            data: {
                username: data.username,
                passwordHash: data.passwordHash,
                department: null,
            },
            include: userAccessInclude,
        });
    }
}
