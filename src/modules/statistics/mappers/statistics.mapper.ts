import type {
    CurrentProductionStatisticsResponse,
    DailyPerformanceStatisticsResponse,
    HistoricalStatisticsResponse,
    StatisticsCompanyResponse,
} from '../types/responses/statistics.response.types.js';
import moment from '../../../shared/utils/date/formatDate.js';

type HistoricalOrderItem = {
    quantity: number;
    finishedAt: Date | null;
    product: { skuCode: string; model: string };
    order: {
        id: number;
        createdAt: Date;
        company: string | null;
        contractor: { name: string } | null;
    };
};
type CompletedItem = { quantity: number; finishedAt: Date | null };
type CurrentOrderItem = CompletedItem & {
    workflowStatus: { isTerminal: boolean } | null;
    finishedBy: { id: number; username: string } | null;
    order: { id: number; dateTo: Date | null; name: string | null };
};
type CurrentShortage = CompletedItem & {
    workflowStatus: { isTerminal: boolean };
    creator: { id: number; username: string } | null;
};
type DailyCompletedItem = {
    quantity: number;
    finishedAt: Date | null;
    finishedBy: { id: number; username: string } | null;
};

export function toHistoricalStatisticsResponse(input: {
    orderItems: HistoricalOrderItem[];
    shortages: CompletedItem[];
}): HistoricalStatisticsResponse {
    const orders = groupOrderItems(input.orderItems);
    const companies = new Map<string, StatisticsCompanyResponse>();
    const products = new Map<
        string,
        { sku: string; model: string; totalQty: number; orderCount: number }
    >();
    const monthlyData = new Map<
        string,
        { orderCount: number; productQty: number }
    >();
    const trendData = new Map<
        string,
        { newOrders: number; completedOrders: number }
    >();
    const completionTimes: number[] = [];

    orders.forEach((order) => {
        const company = companies.get(order.company) ?? {
            name: order.company,
            orderCount: 0,
            totalQty: 0,
        };
        company.orderCount += 1;
        companies.set(order.company, company);
        const month = moment.utc(order.createdAt).format('YYYY-MM');
        const monthly = monthlyData.get(month) ?? {
            orderCount: 0,
            productQty: 0,
        };
        monthly.orderCount += 1;
        monthlyData.set(month, monthly);
        incrementTrend(trendData, month, 'newOrders');

        order.items.forEach((item) => {
            company.totalQty += item.quantity;
            monthly.productQty += item.quantity;
            const product = products.get(item.product.skuCode) ?? {
                sku: item.product.skuCode,
                model: item.product.model,
                totalQty: 0,
                orderCount: 0,
            };
            product.totalQty += item.quantity;
            product.orderCount += 1;
            products.set(product.sku, product);
            if (!item.finishedAt) return;
            incrementTrend(
                trendData,
                moment.utc(item.finishedAt).format('YYYY-MM'),
                'completedOrders',
            );
            const completionDays = Math.round(
                moment(item.finishedAt).diff(moment(order.createdAt)) /
                    86_400_000,
            );
            if (completionDays >= 0 && completionDays < 365)
                completionTimes.push(completionDays);
        });
    });

    return {
        totalOrders: orders.size,
        totalProducts: input.orderItems.reduce(
            (total, item) => total + item.quantity,
            0,
        ),
        avgCompletionDays: completionTimes.length
            ? Math.round(
                  completionTimes.reduce((total, value) => total + value, 0) /
                      completionTimes.length,
              )
            : 0,
        topCompaniesByOrders: [...companies.values()].sort(
            (first, second) => second.orderCount - first.orderCount,
        ),
        topCompaniesByQty: [...companies.values()].sort(
            (first, second) => second.totalQty - first.totalQty,
        ),
        topProducts: [...products.values()]
            .sort((first, second) => second.totalQty - first.totalQty)
            .slice(0, 70),
        monthlyData: [...monthlyData.entries()]
            .sort(([first], [second]) => first.localeCompare(second))
            .map(([month, data]) => ({ month, ...data })),
        weeklyCompletedProducts: toWeeklyCompletedProducts(
            input.orderItems,
            input.shortages,
        ),
        trendData: [...trendData.entries()]
            .sort(([first], [second]) => first.localeCompare(second))
            .map(([month, data]) => ({ month, ...data })),
    };
}

export function toCurrentProductionStatisticsResponse(input: {
    orderItems: CurrentOrderItem[];
    shortages: CurrentShortage[];
}): CurrentProductionStatisticsResponse {
    const today = moment().startOf('day').toDate();
    const items = [
        ...input.orderItems.map((item) => ({
            ...item,
            worker: item.finishedBy,
        })),
        ...input.shortages.map((item) => ({ ...item, worker: item.creator })),
    ];
    const completedQty = items
        .filter((item) => item.workflowStatus?.isTerminal)
        .reduce((total, item) => total + item.quantity, 0);
    const nearestDeadline = input.orderItems
        .map((item) => item.order)
        .filter((order) => order.dateTo && order.dateTo >= today)
        .sort(
            (first, second) =>
                first.dateTo!.getTime() - second.dateTo!.getTime(),
        )[0];
    const totalQty = items.reduce((total, item) => total + item.quantity, 0);

    return {
        activeOrders: new Set(input.orderItems.map((item) => item.order.id))
            .size,
        activeShortages: input.shortages.length,
        totalQty,
        completedQty,
        completedTodayQty: items
            .filter((item) => item.finishedAt && item.finishedAt >= today)
            .reduce((total, item) => total + item.quantity, 0),
        remainingQty: Math.max(0, totalQty - completedQty),
        nearestDeadline: nearestDeadline?.dateTo
            ? {
                  date: moment(nearestDeadline.dateTo).toISOString(),
                  orderName: nearestDeadline.name,
              }
            : null,
        workerRanking: toWorkerRanking(items, completedQty),
    };
}

export function toDailyPerformanceStatisticsResponse(input: {
    completedOrderItems: DailyCompletedItem[];
    cutOrderItems: Array<{ quantity: number }>;
    completedShortages: DailyCompletedItem[];
    cutShortages: Array<{ quantity: number }>;
}): DailyPerformanceStatisticsResponse {
    const workers = new Map<
        number,
        { username: string; wholesaleQty: number; shortagesQty: number }
    >();

    addWorkerCompletion(workers, input.completedOrderItems, 'wholesaleQty');
    addWorkerCompletion(workers, input.completedShortages, 'shortagesQty');

    return {
        wholesale: {
            completedItems: input.completedOrderItems.length,
            completedQty: sumQuantity(input.completedOrderItems),
            cutItems: input.cutOrderItems.length,
            cutQty: sumQuantity(input.cutOrderItems),
        },
        shortages: {
            completedItems: input.completedShortages.length,
            completedQty: sumQuantity(input.completedShortages),
            cutItems: input.cutShortages.length,
            cutQty: sumQuantity(input.cutShortages),
        },
        workerCompletion: [...workers.entries()]
            .map(([userId, worker]) => ({ userId, ...worker }))
            .sort(
                (first, second) =>
                    second.wholesaleQty + second.shortagesQty -
                    (first.wholesaleQty + first.shortagesQty),
            ),
        productionRate: toProductionRate(
            [...input.completedOrderItems, ...input.completedShortages].filter(
                hasFinishedAt,
            ),
        ),
    };
}

function addWorkerCompletion(
    workers: Map<
        number,
        { username: string; wholesaleQty: number; shortagesQty: number }
    >,
    items: DailyCompletedItem[],
    source: 'wholesaleQty' | 'shortagesQty',
): void {
    items.forEach((item) => {
        if (!item.finishedBy) return;
        const worker = workers.get(item.finishedBy.id) ?? {
            username: item.finishedBy.username,
            wholesaleQty: 0,
            shortagesQty: 0,
        };
        worker[source] += item.quantity;
        workers.set(item.finishedBy.id, worker);
    });
}

function sumQuantity(items: Array<{ quantity: number }>): number {
    return items.reduce((total, item) => total + item.quantity, 0);
}

function hasFinishedAt(
    item: DailyCompletedItem,
): item is DailyCompletedItem & { finishedAt: Date } {
    return item.finishedAt !== null;
}

function toProductionRate(
    items: Array<{ quantity: number; finishedAt: Date }>,
): DailyPerformanceStatisticsResponse['productionRate'] {
    const completionsByDay = new Map<
        string,
        Array<{ quantity: number; finishedAt: Date }>
    >();

    items.forEach((item) => {
        const day = moment.utc(item.finishedAt).format('YYYY-MM-DD');
        const completions = completionsByDay.get(day) ?? [];
        completions.push(item);
        completionsByDay.set(day, completions);
    });

    let completedQty = 0;
    let elapsedMinutes = 0;

    completionsByDay.forEach((completions) => {
        if (completions.length < 2) return;

        const completionTimes = completions.map((item) => item.finishedAt.getTime());
        const dayElapsedMinutes = Math.round(
            (Math.max(...completionTimes) - Math.min(...completionTimes)) / 60_000,
        );
        if (dayElapsedMinutes < 1) return;

        elapsedMinutes += dayElapsedMinutes;
        completedQty += sumQuantity(completions);
    });

    if (!elapsedMinutes) return null;

    return {
        qtyPerMinute: Number(
            (completedQty / elapsedMinutes).toFixed(2),
        ),
        completedQty,
        elapsedMinutes,
    };
}

function groupOrderItems(items: HistoricalOrderItem[]) {
    const orders = new Map<
        number,
        { createdAt: Date; company: string; items: HistoricalOrderItem[] }
    >();
    items.forEach((item) => {
        const order = orders.get(item.order.id);
        if (order) {
            order.items.push(item);
            return;
        }
        orders.set(item.order.id, {
            createdAt: item.order.createdAt,
            company:
                item.order.contractor?.name ??
                item.order.company ??
                'Nieznany kontrahent',
            items: [item],
        });
    });
    return orders;
}

function toWeeklyCompletedProducts(
    orderItems: CompletedItem[],
    shortages: CompletedItem[],
) {
    const weeks = new Map<
        string,
        {
            label: string;
            wholesaleQty: number;
            shortagesQty: number;
            totalQty: number;
        }
    >();
    addCompletedItems(weeks, orderItems, 'wholesaleQty');
    addCompletedItems(weeks, shortages, 'shortagesQty');
    return [...weeks.entries()]
        .sort(([first], [second]) => first.localeCompare(second))
        .map(([week, data]) => ({ week, ...data }));
}

function addCompletedItems(
    weeks: Map<
        string,
        {
            label: string;
            wholesaleQty: number;
            shortagesQty: number;
            totalQty: number;
        }
    >,
    items: CompletedItem[],
    source: 'wholesaleQty' | 'shortagesQty',
): void {
    items.forEach((item) => {
        if (!item.finishedAt) return;
        const weekStart = moment(item.finishedAt).startOf('isoWeek');
        const week = weekStart.clone().utc().format('YYYY-MM-DD');
        const entry = weeks.get(week) ?? {
            label: `${week} – ${weekStart
                .clone()
                .add(6, 'days')
                .utc()
                .format('YYYY-MM-DD')}`,
            wholesaleQty: 0,
            shortagesQty: 0,
            totalQty: 0,
        };
        entry[source] += item.quantity;
        entry.totalQty += item.quantity;
        weeks.set(week, entry);
    });
}

function toWorkerRanking(
    items: Array<
        CompletedItem & { worker: { id: number; username: string } | null }
    >,
    completedQty: number,
): CurrentProductionStatisticsResponse['workerRanking'] {
    const workers = new Map<
        number,
        { username: string; completedQty: number; completedItems: number }
    >();
    items.forEach((item) => {
        if (!item.finishedAt || !item.worker) return;
        const worker = workers.get(item.worker.id) ?? {
            username: item.worker.username,
            completedQty: 0,
            completedItems: 0,
        };
        worker.completedQty += item.quantity;
        worker.completedItems += 1;
        workers.set(item.worker.id, worker);
    });
    return [...workers.entries()]
        .map(([userId, worker]) => ({
            userId,
            ...worker,
            share: completedQty
                ? Math.round((worker.completedQty / completedQty) * 100)
                : 0,
        }))
        .sort((first, second) => second.completedQty - first.completedQty);
}

function incrementTrend(
    data: Map<string, { newOrders: number; completedOrders: number }>,
    month: string,
    key: 'newOrders' | 'completedOrders',
): void {
    const entry = data.get(month) ?? { newOrders: 0, completedOrders: 0 };
    entry[key] += 1;
    data.set(month, entry);
}
