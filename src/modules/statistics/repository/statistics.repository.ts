import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import moment from '../../../shared/utils/formatDate.js';
import type {
    DailyPerformanceStatisticsQuery,
    StatisticsQuery,
} from '../types/requests/statistics.request.types.js';

export class StatisticsRepository {
    async findHistoricalOrderItems(query: StatisticsQuery) {
        return prisma.orderItem.findMany({
            where: {
                order: {
                    department:
                        query.department === 'all'
                            ? undefined
                            : { slug: query.department },
                    createdAt: toDateRange(query),
                },
            },
            select: {
                quantity: true,
                finishedAt: true,
                product: { select: { skuCode: true, model: true } },
                order: {
                    select: {
                        id: true,
                        createdAt: true,
                        company: true,
                        contractor: { select: { name: true } },
                    },
                },
            },
        });
    }

    async findHistoricalShortages(query: StatisticsQuery) {
        return prisma.brakiShortage.findMany({
            where: {
                department:
                    query.department === 'all'
                        ? undefined
                        : { slug: query.department },
                updatedAt: toDateRange(query),
            },
            select: {
                quantity: true,
                finishedAt: true,
            },
        });
    }

    async findCurrentOrderItems(department: string) {
        return prisma.orderItem.findMany({
            where: {
                order: {
                    isArchived: false,
                    department:
                        department === 'all' ? undefined : { slug: department },
                },
            },
            select: {
                quantity: true,
                finishedAt: true,
                workflowStatus: { select: { isTerminal: true } },
                finishedBy: { select: { id: true, username: true } },
                order: { select: { id: true, dateTo: true, name: true } },
            },
        });
    }

    async findCurrentShortages(department: string) {
        return prisma.brakiShortage.findMany({
            where: {
                isArchived: false,
                department:
                    department === 'all' ? undefined : { slug: department },
            },
            select: {
                quantity: true,
                finishedAt: true,
                workflowStatus: { select: { isTerminal: true } },
                creator: { select: { id: true, username: true } },
            },
        });
    }

    async findOrderItemsFinishedOnDate(query: DailyPerformanceStatisticsQuery) {
        return prisma.orderItem.findMany({
            where: {
                finishedAt: toDayRange(query.date),
                order: {
                    department:
                        query.department === 'all'
                            ? undefined
                            : { slug: query.department },
                },
            },
            select: {
                quantity: true,
                finishedAt: true,
                finishedBy: { select: { id: true, username: true } },
            },
        });
    }

    async findOrderItemsCutOnDate(query: DailyPerformanceStatisticsQuery) {
        return prisma.orderItem.findMany({
            where: {
                cutAt: toDayRange(query.date),
                order: {
                    department:
                        query.department === 'all'
                            ? undefined
                            : { slug: query.department },
                },
            },
            select: { quantity: true },
        });
    }

    async findShortagesFinishedOnDate(query: DailyPerformanceStatisticsQuery) {
        return prisma.brakiShortage.findMany({
            where: {
                finishedAt: toDayRange(query.date),
                department:
                    query.department === 'all'
                        ? undefined
                        : { slug: query.department },
            },
            select: {
                quantity: true,
                finishedAt: true,
                finishedBy: { select: { id: true, username: true } },
            },
        });
    }

    async findShortagesCutOnDate(query: DailyPerformanceStatisticsQuery) {
        return prisma.brakiShortage.findMany({
            where: {
                cutAt: toDayRange(query.date),
                department:
                    query.department === 'all'
                        ? undefined
                        : { slug: query.department },
            },
            select: { quantity: true },
        });
    }
}

function toDateRange(
    query: StatisticsQuery,
): Prisma.DateTimeFilter | undefined {
    if (!query.dateFrom && !query.dateTo) return undefined;

    return {
        gte: query.dateFrom,
        lte: query.dateTo
            ? moment.utc(query.dateTo).endOf('day').toDate()
            : undefined,
    };
}

function toDayRange(date: Date): Prisma.DateTimeFilter {
    return {
        gte: date,
        lte: moment.utc(date).endOf('day').toDate(),
    };
}
