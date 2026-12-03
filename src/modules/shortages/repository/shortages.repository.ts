import {
    ShortageSource,
    type Department,
    type Prisma,
    type Product,
    type WorkflowStatus,
    MachineType,
} from '@prisma/client';

import { prisma } from '../../../config/prisma.js';
import moment from '../../../shared/utils/date/formatDate.js';
import { shortageSourceCodes, shortageStatusScope } from '../constants/shortages.const.js';
import type {
    CreateShortageRequest,
    GetShortagesQuery,
    PatchShortageRequest,
} from '../types/requests/shortages.request.types.js';

const shortageInclude = {
    department: {
        select: {
            id: true,
            slug: true,
            name: true,
            shortcut: true,
        },
    },
    product: {
        select: {
            id: true,
            skuCode: true,
            model: true,
            manualDimensions: true,
            thumbnailPath: true,
            imagePath: true,
            assignedToId: true,
            assignedTo: {
                select: {
                    id: true,
                    username: true,
                    avatar: true,
                },
            },
        },
    },
    laser: {
        select: {
            id: true,
            name: true,
            color: true,
        },
    },
    workflowStatus: true,
    creator: {
        select: {
            id: true,
            username: true,
        },
    },
    finishedBy: {
        select: {
            id: true,
            username: true,
        },
    },
    assignedTo: {
        select: {
            id: true,
            username: true,
            avatar: true,
        },
    },
} satisfies Prisma.BrakiShortageInclude;

export type ShortageWithDetails = Prisma.BrakiShortageGetPayload<{
    include: typeof shortageInclude;
}>;

export type ShortageProduct = Pick<
    Product,
    'id' | 'departmentId' | 'skuCode' | 'model' | 'manualDimensions' | 'moq'
>;

export class ShortagesRepository {
    async findShortages(
        query: GetShortagesQuery,
        departmentSlugs?: string[],
    ): Promise<ShortageWithDetails[]> {
        return prisma.brakiShortage.findMany({
            where: {
                AND: [
                    {
                        departmentId: query.departmentId,
                        isArchived: query.isArchived,
                        department: query.departmentSlug
                            ? {
                                  slug: query.departmentSlug,
                                  active: 1,
                              }
                            : undefined,
                        workflowStatus: query.status
                            ? {
                                  scope: shortageStatusScope,
                                  code: query.status,
                              }
                            : undefined,
                    },
                    ...(departmentSlugs ? [{ department: { slug: { in: departmentSlugs } } }] : []),
                ],
            },
            include: shortageInclude,
            orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        });
    }

    async findShortageById(id: number): Promise<ShortageWithDetails | null> {
        return prisma.brakiShortage.findUnique({
            where: { id },
            include: shortageInclude,
        });
    }

    async findStatuses(): Promise<WorkflowStatus[]> {
        return prisma.workflowStatus.findMany({
            where: {
                scope: shortageStatusScope,
                active: true,
                departmentId: null,
                isArchiveStatus: false,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: shortageStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findArchiveStatus(): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: shortageStatusScope,
                active: true,
                departmentId: null,
                isArchiveStatus: true,
            },
        });
    }

    async findTerminalShortagesForAutoArchive(cutoff: Date): Promise<ShortageWithDetails[]> {
        return prisma.brakiShortage.findMany({
            where: {
                isArchived: false,
                workflowStatus: {
                    scope: shortageStatusScope,
                    isTerminal: true,
                    isArchiveStatus: false,
                },
                OR: [
                    { finishedAt: { lte: cutoff } },
                    {
                        finishedAt: null,
                        updatedAt: { lte: cutoff },
                    },
                ],
            },
            include: shortageInclude,
            orderBy: [
                { finishedAt: 'asc' },
                { updatedAt: 'asc' },
                { id: 'asc' },
            ],
        });
    }

    async findInitialStatus(): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: shortageStatusScope,
                active: true,
                departmentId: null,
                isArchiveStatus: false,
                isCutStatus: false,
                isTerminal: false,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findDepartment(
        input: Pick<
            CreateShortageRequest,
            'departmentId' | 'departmentSlug'
        >,
    ): Promise<Department | null> {
        return prisma.department.findFirst({
            where: {
                id: input.departmentId,
                slug: input.departmentSlug,
                active: 1,
            },
        });
    }

    async findProductById(id: number): Promise<ShortageProduct | null> {
        return prisma.product.findUnique({
            where: { id },
            select: {
                id: true,
                departmentId: true,
                skuCode: true,
                model: true,
                manualDimensions: true,
                moq: true,
            },
        });
    }

    async findProductBySkuCode(
        skuCode: string,
    ): Promise<ShortageProduct | null> {
        return prisma.product.findFirst({
            where: {
                skuCode: {
                    equals: skuCode,
                    mode: 'insensitive',
                },
            },
            select: {
                id: true,
                departmentId: true,
                skuCode: true,
                model: true,
                manualDimensions: true,
                moq: true,
            },
        });
    }

    async laserExists(id: number): Promise<boolean> {
        const laser = await prisma.machine.findUnique({
            where: { id, type: MachineType.LASER, active: true },
            select: { id: true },
        });

        return Boolean(laser);
    }

    async userExists(id: number): Promise<boolean> {
        const user = await prisma.appUser.findUnique({
            where: { id },
            select: { id: true },
        });

        return Boolean(user);
    }

    async findRecentDuplicate(input: {
        skuCode: string;
        productId?: number;
        updatedAfter: Date;
    }): Promise<ShortageWithDetails | null> {
        const duplicateIdentifiers: Prisma.BrakiShortageWhereInput[] = [
            {
                skuCode: {
                    equals: input.skuCode,
                    mode: 'insensitive',
                },
            },
            {
                product: {
                    skuCode: {
                        equals: input.skuCode,
                        mode: 'insensitive',
                    },
                },
            },
        ];

        if (input.productId) {
            duplicateIdentifiers.push({ productId: input.productId });
        }

        return prisma.brakiShortage.findFirst({
            where: {
                AND: [
                    { OR: duplicateIdentifiers },
                    {
                        OR: [
                            { isArchived: false },
                            { archivedAt: { gte: input.updatedAfter } },
                            { updatedAt: { gte: input.updatedAfter } },
                        ],
                    },
                ],
            },
            include: shortageInclude,
            orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        });
    }

    async createShortage(input: {
        data: CreateShortageRequest;
        departmentId: number;
        product: ShortageProduct | null;
        statusId: number;
        createdBy: number | null;
        finishedById: number | null;
        cutAt: Date | null;
        finishedAt: Date | null;
    }): Promise<ShortageWithDetails> {
        const shortage = await prisma.brakiShortage.create({
            data: {
                departmentId: input.departmentId,
                productId: input.product?.id ?? input.data.productId ?? null,
                laserId: input.data.laserId ?? null,
                productName: input.product ? null : input.data.productName ?? null,
                skuCode: input.product ? null : input.data.skuCode ?? null,
                dimension: input.product ? null : input.data.dimension ?? null,
                quantity: input.data.quantity,
                reason: input.data.reason ?? null,
                imagePath: input.product ? null : input.data.imagePath ?? null,
                source: toPrismaShortageSource(input.data.source),
                timestamp: moment().toISOString(),
                createdBy: input.createdBy,
                finishedById: input.finishedById,
                assignedToId: input.data.assignedToId,
                statusId: input.statusId,
                cutAt: input.cutAt,
                finishedAt: input.finishedAt,
            },
            select: { id: true },
        });

        return prisma.brakiShortage.findUniqueOrThrow({
            where: { id: shortage.id },
            include: shortageInclude,
        });
    }

    async updateShortage(
        id: number,
        input: PatchShortageRequest & {
            departmentId?: number;
            product?: ShortageProduct | null;
            statusId?: number;
            cutAt?: Date | null;
            finishedAt?: Date | null;
            finishedById?: number | null;
        },
    ): Promise<ShortageWithDetails> {
        return prisma.brakiShortage.update({
            where: { id },
            data: {
                departmentId: input.departmentId,
                productId: input.product?.id ?? input.productId,
                laserId: input.laserId,
                productName: input.product ? null : input.productName,
                skuCode: input.product ? null : input.skuCode,
                dimension: input.product ? null : input.dimension,
                quantity: input.quantity,
                reason: input.reason,
                imagePath: input.imagePath,
                source:
                    input.source === undefined
                        ? undefined
                        : toPrismaShortageSource(input.source),
                statusId: input.statusId,
                cutAt: input.cutAt,
                finishedAt: input.finishedAt,
                finishedById: input.finishedById,
                assignedToId: input.assignedToId,
            },
            include: shortageInclude,
        });
    }

    async archiveShortage(input: {
        shortage: ShortageWithDetails;
        archivedStatusId: number;
        fallbackFinishedById: number | null;
    }): Promise<ShortageWithDetails> {
        const now = new Date();
        const isAlreadyTerminal = input.shortage.workflowStatus.isTerminal;

        return prisma.$transaction(async (transaction) => {
            await transaction.brakiShortage.update({
                where: { id: input.shortage.id },
                data: {
                    isArchived: true,
                    statusId: input.archivedStatusId,
                    archivedAt: now,
                    finishedAt: isAlreadyTerminal ? undefined : now,
                    finishedById: isAlreadyTerminal
                        ? undefined
                        : input.fallbackFinishedById,
                    cutAt: input.shortage.cutAt ?? now,
                },
            });

            return transaction.brakiShortage.findUniqueOrThrow({
                where: { id: input.shortage.id },
                include: shortageInclude,
            });
        });
    }

}

function toPrismaShortageSource(source?: string | null): ShortageSource | null {
    if (source === shortageSourceCodes.browserApp)
        return ShortageSource.BrowserApp;
    if (source === shortageSourceCodes.mobileApp)
        return ShortageSource.MobileApp;

    return null;
}
