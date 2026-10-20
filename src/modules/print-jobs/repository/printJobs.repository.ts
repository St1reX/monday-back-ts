import type { Prisma, PrintClient, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { shortageStatusScope } from '../../shortages/constants/shortages.const.js';
import { warehouseItemStatusScope } from '../../warehouse/constants/warehouse.const.js';
import { printJobStatusCodes, printJobStatusScope } from '../constants/printJobs.const.js';
import type {
    CreatePrintClientRequest,
    CreatePrintJobRequest,
    ListPrintJobsQuery,
} from '../types/requests/printJobs.request.types.js';

const printJobInclude = {
    printClient: {
        select: {
            name: true,
            productionSite: { select: { slug: true, name: true } },
            warehouse: { select: { slug: true, name: true } },
        },
    },
    shortage: {
        select: {
            id: true,
            isArchived: true,
            sourceWarehouseOrderItemId: true,
            department: { select: { slug: true } },
            workflowStatus: { select: { isTerminal: true } },
        },
    },
    workflowStatus: true,
} satisfies Prisma.PrintJobInclude;

const printClientInclude = {
    productionSite: true,
    warehouse: true,
} satisfies Prisma.PrintClientInclude;

export type PrintJobWithDetails = Prisma.PrintJobGetPayload<{
    include: typeof printJobInclude;
}>;

export type PrintClientWithContext = Prisma.PrintClientGetPayload<{
    include: typeof printClientInclude;
}>;

export type PrintProductionSiteWithClientCount = Prisma.ProductionSiteGetPayload<{
    include: {
        _count: {
            select: {
                printClients: true;
            };
        };
    };
}>;

export type PrintWarehouseWithClientCount = Prisma.WarehouseGetPayload<{
    include: {
        _count: {
            select: {
                printClients: true;
            };
        };
    };
}>;

export class PrintJobsRepository {
    async findProductionSites(): Promise<PrintProductionSiteWithClientCount[]> {
        return prisma.productionSite.findMany({
            include: {
                _count: {
                    select: {
                        printClients: { where: { active: 1 } },
                    },
                },
            },
            orderBy: { name: 'asc' },
        });
    }

    async findWarehouses(): Promise<PrintWarehouseWithClientCount[]> {
        return prisma.warehouse.findMany({
            include: {
                _count: {
                    select: {
                        printClients: { where: { active: 1 } },
                    },
                },
            },
            orderBy: { name: 'asc' },
        });
    }

    async findProductionSiteById(id: number) {
        return prisma.productionSite.findUnique({
            where: { id },
            select: { id: true, slug: true, name: true },
        });
    }

    async findActiveWarehouseById(id: number) {
        return prisma.warehouse.findFirst({
            where: { id, active: 1 },
            select: {
                id: true,
                slug: true,
                name: true,
            },
        });
    }

    async findProductBySkuCode(skuCode: string) {
        return prisma.product.findUnique({
            where: { skuCode },
            select: { model: true },
        });
    }

    async findStatuses(): Promise<WorkflowStatus[]> {
        return prisma.workflowStatus.findMany({
            where: {
                scope: printJobStatusScope,
                active: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: printJobStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findShortageStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: shortageStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findWarehouseItemStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: warehouseItemStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findClients(): Promise<PrintClientWithContext[]> {
        return prisma.printClient.findMany({
            where: { active: 1 },
            include: printClientInclude,
            orderBy: { name: 'asc' },
        });
    }

    async findClientById(id: number): Promise<PrintClientWithContext | null> {
        return prisma.printClient.findUnique({
            where: { id },
            include: printClientInclude,
        });
    }

    async findClientByApiKey(apiKey: string): Promise<PrintClientWithContext | null> {
        return prisma.printClient.findFirst({
            where: {
                apiKey,
                active: 1,
                OR: [
                    {
                        productionSiteId: { not: null },
                    },
                    {
                        warehouseId: { not: null },
                        warehouse: { active: 1 },
                    },
                ],
            },
            include: printClientInclude,
        });
    }

    async createClient(data: CreatePrintClientRequest & { apiKey: string }): Promise<PrintClientWithContext> {
        const client = await prisma.printClient.create({
            data: {
                productionSiteId: data.productionSiteId || null,
                warehouseId: data.warehouseId || null,
                name: data.name || 'Print client',
                apiKey: data.apiKey,
                active: 1,
            },
            select: { id: true },
        });

        return prisma.printClient.findUniqueOrThrow({
            where: { id: client.id },
            include: printClientInclude,
        });
    }

    async deactivateClient(id: number): Promise<void> {
        await prisma.printClient.update({
            where: { id },
            data: { active: 0 },
        });
    }

    async findClientStatusCounts(clientId: number): Promise<Record<string, number>> {
        const rows = await prisma.printJob.groupBy({
            by: ['statusId'],
            where: { printClientId: clientId },
            _count: { id: true },
        });
        const statuses = await this.findStatuses();
        const statusById = new Map(statuses.map((status) => [status.id, status.code]));
        const counts: Record<string, number> = {};

        rows.forEach((row) => {
            const statusCode = statusById.get(row.statusId);
            if (statusCode) counts[statusCode] = row._count.id;
        });

        return counts;
    }

    async findJobs(query: ListPrintJobsQuery): Promise<PrintJobWithDetails[]> {
        return prisma.printJob.findMany({
            where: this.buildJobsWhere(query),
            include: printJobInclude,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip: (query.page - 1) * query.pageSize,
            take: query.pageSize,
        });
    }

    async countJobs(query: ListPrintJobsQuery): Promise<number> {
        return prisma.printJob.count({ where: this.buildJobsWhere(query) });
    }

    async findJobStatusCounts(query: ListPrintJobsQuery): Promise<Record<string, number>> {
        const [rows, statuses] = await Promise.all([
            prisma.printJob.groupBy({
                by: ['statusId'],
                where: this.buildJobsWhere(query),
                _count: { id: true },
            }),
            this.findStatuses(),
        ]);
        const statusById = new Map(statuses.map((status) => [status.id, status.code]));

        return rows.reduce<Record<string, number>>((counts, row) => {
            const code = statusById.get(row.statusId);
            if (code) counts[code] = row._count.id;
            return counts;
        }, {});
    }

    async countCompletedJobsSince(query: ListPrintJobsQuery, completedAt: Date): Promise<number> {
        return prisma.printJob.count({
            where: {
                ...this.buildJobsWhere(query),
                workflowStatus: { code: printJobStatusCodes.completed },
                completedAt: { gte: completedAt },
            },
        });
    }

    async findJobsByClientId(clientId: number): Promise<PrintJobWithDetails[]> {
        return prisma.printJob.findMany({
            where: { printClientId: clientId },
            include: printJobInclude,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        });
    }

    async findJobById(id: number): Promise<PrintJobWithDetails | null> {
        return prisma.printJob.findUnique({
            where: { id },
            include: printJobInclude,
        });
    }

    async createJob(input: {
        data: CreatePrintJobRequest;
        productName: string;
        filePath: string | null;
        printClientId: number;
        statusId: number;
        shortageId?: number;
    }): Promise<PrintJobWithDetails> {
        const job = await prisma.printJob.create({
            data: {
                printClientId: input.printClientId,
                shortageId: input.shortageId,
                skuCode: input.data.skuCode || null,
                productName: input.productName,
                quantity: input.data.quantity || 1,
                isColor: input.data.isColor ? 1 : 0,
                printSize: input.data.printSize,
                filePath: input.filePath,
                statusId: input.statusId,
            },
            select: { id: true },
        });

        return prisma.printJob.findUniqueOrThrow({
            where: { id: job.id },
            include: printJobInclude,
        });
    }

    async claimJobs(input: {
        client: PrintClient;
        pendingStatusId: number;
        claimedStatusId: number;
    }): Promise<PrintJobWithDetails[]> {
        return prisma.$transaction(async (transaction) => {
            const pendingJobs = await transaction.printJob.findMany({
                where: {
                    printClientId: input.client.id,
                    statusId: input.pendingStatusId,
                },
                orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
                select: { id: true },
            });
            const jobIds = pendingJobs.map((job) => job.id);

            if (jobIds.length > 0) {
                await transaction.printJob.updateMany({
                    where: {
                        id: { in: jobIds },
                        statusId: input.pendingStatusId,
                    },
                    data: {
                        statusId: input.claimedStatusId,
                        claimedAt: new Date(),
                    },
                });
            }

            return transaction.printJob.findMany({
                where: { id: { in: jobIds } },
                include: printJobInclude,
                orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            });
        });
    }

    async updateJobStatus(input: {
        jobId: number;
        statusId: number;
        completedAt?: Date | null;
        claimedAt?: Date | null;
        shortage?: {
            id: number;
            statusId: number;
            warehouseItemStatusId: number | null;
        };
    }): Promise<{ job: PrintJobWithDetails; completedShortageId: number | null }> {
        return prisma.$transaction(async (transaction) => {
            const job = await transaction.printJob.update({
                where: { id: input.jobId },
                data: {
                    statusId: input.statusId,
                    completedAt: input.completedAt,
                    claimedAt: input.claimedAt,
                },
                include: printJobInclude,
            });

            if (!input.shortage) return { job, completedShortageId: null };

            await transaction.brakiShortage.update({
                where: { id: input.shortage.id },
                data: {
                    statusId: input.shortage.statusId,
                    finishedAt: new Date(),
                    finishedById: null,
                },
            });

            if (input.shortage.warehouseItemStatusId && job.shortage?.sourceWarehouseOrderItemId) {
                await transaction.warehouseOrderItem.update({
                    where: { id: job.shortage.sourceWarehouseOrderItemId },
                    data: { statusId: input.shortage.warehouseItemStatusId },
                });
            }

            return { job, completedShortageId: input.shortage.id };
        });
    }

    private buildJobsWhere(query: ListPrintJobsQuery): Prisma.PrintJobWhereInput {
        return {
            printClientId: query.clientId,
        };
    }
}
