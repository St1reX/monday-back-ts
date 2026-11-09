import { WarehouseOrderType } from '@prisma/client';
import { appLogger } from '../../config/logger/appLogger.js';
import { prisma } from '../../config/prisma.js';
import { orderStatusCodes, orderStatusScope } from '../../modules/orders/constants/orders.const.js';
import { palletStatusCodes, palletStatusScope } from '../../modules/pallets/constants/pallets.const.js';
import {
    warehouseOrderStatusCodes,
} from '../../modules/warehouse/constants/warehouse.const.js';
import { broadcastWarehouseChange } from '../../modules/warehouse/sockets/warehouseSockets.js';
import { broadcastOrderReadyForWarehouse } from '../../modules/orders/sockets/orderSockets.js';
import { departmentOrdersCompletionConfig } from './departmentOrdersCompletion.config.js';

const CRON_PALLET_PREFIX = 'CRON';
const URGENT_ACTION_TITLE = 'Wymagana pilna akcja';

type DepartmentOrderCandidate = {
    id: number;
    name: string | null;
    departmentId: number;
    department: { name: string; notificationRecipientUserId: number | null };
    items: Array<{ id: number }>;
    sourceWarehouseOrder: {
        id: number;
        orderNumber: string;
        orderType: WarehouseOrderType;
        noPallets: boolean;
    };
};

function millisecondsUntilNextRun(hour: number): number {
    const nextRun = new Date();
    nextRun.setHours(hour, 0, 0, 0);
    if (nextRun <= new Date()) nextRun.setDate(nextRun.getDate() + 1);
    return nextRun.getTime() - Date.now();
}

function orderLabel(order: DepartmentOrderCandidate): string {
    return order.name || `Zamówienie ${order.sourceWarehouseOrder.orderNumber}`;
}

function requiresManualConfirmation(order: DepartmentOrderCandidate): boolean {
    return order.sourceWarehouseOrder.orderType === WarehouseOrderType.BULK && !order.sourceWarehouseOrder.noPallets;
}

function requiresAutomaticPallet(order: DepartmentOrderCandidate): boolean {
    return order.sourceWarehouseOrder.orderType === WarehouseOrderType.BULK && order.sourceWarehouseOrder.noPallets;
}

function getNextCronPalletName(existingNames: string[]): string {
    const largestNumber = existingNames.reduce((largest, name) => {
        const match = new RegExp(`^${CRON_PALLET_PREFIX}(\\d+)$`).exec(name);
        return match?.[1] ? Math.max(largest, Number.parseInt(match[1], 10)) : largest;
    }, 0);

    return `${CRON_PALLET_PREFIX}${String(largestNumber + 1).padStart(2, '0')}`;
}

async function findCandidates(): Promise<DepartmentOrderCandidate[]> {
    return prisma.order.findMany({
        where: {
            isArchived: false,
            workflowStatus: { isTerminal: false },
            sourceWarehouseOrder: {
                workflowStatus: { code: warehouseOrderStatusCodes.inProductionShortages },
            },
            items: {
                some: {},
                every: { workflowStatus: { isTerminal: true } },
            },
        },
        select: {
            id: true,
            name: true,
            departmentId: true,
            department: { select: { name: true, notificationRecipientUserId: true } },
            items: { select: { id: true } },
            sourceWarehouseOrder: {
                select: {
                    id: true,
                    orderNumber: true,
                    orderType: true,
                    noPallets: true,
                },
            },
        },
        orderBy: { id: 'asc' },
    }) as Promise<DepartmentOrderCandidate[]>;
}

async function findStatusIds(): Promise<{
    orderStatusId: number;
    palletStatusId: number;
}> {
    const [orderStatus, palletStatus] = await Promise.all([
        prisma.workflowStatus.findFirst({
            where: { scope: orderStatusScope, code: orderStatusCodes.sentToWarehouse, active: true, departmentId: null },
            select: { id: true },
        }),
        prisma.workflowStatus.findFirst({
            where: { scope: palletStatusScope, code: palletStatusCodes.waitingForDriverPickup, active: true, departmentId: null },
            select: { id: true },
        }),
    ]);

    if (!orderStatus || !palletStatus) {
        throw new Error('Brakuje statusu wymaganego przez cron automatycznego kończenia zamówień działowych.');
    }

    return {
        orderStatusId: orderStatus.id,
        palletStatusId: palletStatus.id,
    };
}

async function completeOrder(order: DepartmentOrderCandidate, statusIds: Awaited<ReturnType<typeof findStatusIds>>): Promise<void> {
    await prisma.$transaction(async (transaction) => {
        if (requiresAutomaticPallet(order)) {
            const existingNames = await transaction.pallet.findMany({
                where: {
                    warehouseOrderId: order.sourceWarehouseOrder.id,
                    ownerDepartmentId: order.departmentId,
                },
                select: { name: true },
            });
            const now = new Date();
            const pallet = await transaction.pallet.create({
                data: {
                    warehouseOrderId: order.sourceWarehouseOrder.id,
                    ownerDepartmentId: order.departmentId,
                    statusId: statusIds.palletStatusId,
                    name: getNextCronPalletName(existingNames.map(({ name }) => name)),
                    ready: true,
                    readyForTransportAt: now,
                    finishedAt: now,
                },
                select: { id: true },
            });

            await transaction.palletOrderAssignment.create({
                data: { palletId: pallet.id, orderId: order.id },
            });
            await transaction.orderItem.updateMany({
                where: { id: { in: order.items.map((item) => item.id) } },
                data: { palletId: pallet.id },
            });
        }

        await transaction.order.update({
            where: { id: order.id },
            data: { statusId: statusIds.orderStatusId },
        });
    });
    broadcastOrderReadyForWarehouse(order.id, null);
    broadcastWarehouseChange({
        eventName: 'department_orders_changed',
        warehouseOrderId: order.sourceWarehouseOrder.id,
        departmentOrderIds: [order.id],
        actor: null,
    });
}

async function createManualConfirmationAnnouncements(orders: DepartmentOrderCandidate[]): Promise<number> {
    const ordersByDepartment = new Map<number, DepartmentOrderCandidate[]>();
    orders.forEach((order) => {
        const departmentOrders = ordersByDepartment.get(order.departmentId) ?? [];
        departmentOrders.push(order);
        ordersByDepartment.set(order.departmentId, departmentOrders);
    });

    let created = 0;
    for (const departmentOrders of ordersByDepartment.values()) {
        const notificationRecipientUserId = departmentOrders[0]?.department.notificationRecipientUserId;
        const recipientIds = notificationRecipientUserId ? [notificationRecipientUserId] : [];
        if (recipientIds.length === 0) continue;

        const content = [
            'Administracja bardzo prosi o zatwierdzenie poniższych zamówień i oznaczenie gotowości dla magazynu:',
            '',
            ...departmentOrders.map((order) => `- ${orderLabel(order)}`),
            '',
            'Z góry dziękujemy.',
        ].join('\n');
        const existingAnnouncement = await prisma.announcement.findFirst({
            where: {
                createdBy: null,
                title: URGENT_ACTION_TITLE,
                content,
                targets: {
                    every: { userId: { in: recipientIds } },
                    none: { userId: { notIn: recipientIds } },
                },
            },
            select: { id: true },
        });
        if (existingAnnouncement) continue;

        await prisma.announcement.create({
            data: {
                title: URGENT_ACTION_TITLE,
                content,
                targets: { createMany: { data: recipientIds.map((userId) => ({ userId })) } },
            },
        });
        created += 1;
    }

    return created;
}

async function runDepartmentOrdersCompletionCron(): Promise<void> {
    const candidates = await findCandidates();
    const manualConfirmationOrders = candidates.filter(requiresManualConfirmation);
    const automaticOrders = candidates.filter((order) => !requiresManualConfirmation(order));
    const announcementsCreated = await createManualConfirmationAnnouncements(manualConfirmationOrders);
    const statusIds = await findStatusIds();

    for (const order of automaticOrders) {
        await completeOrder(order, statusIds);
    }

    appLogger.info(
        `[department-orders-completion-cron] Completed ${automaticOrders.length} orders and created ${announcementsCreated} announcements.`,
    );
}

let timer: NodeJS.Timeout | null = null;
let isRunning = false;

async function runSafely(): Promise<void> {
    if (isRunning) {
        appLogger.warn('[department-orders-completion-cron] Previous run is still in progress.');
        return;
    }

    isRunning = true;
    try {
        await runDepartmentOrdersCompletionCron();
    } catch (error) {
        appLogger.error(`[department-orders-completion-cron] Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
        isRunning = false;
    }
}

function schedule(hour: number): void {
    const delay = millisecondsUntilNextRun(hour);
    timer = setTimeout(async () => {
        await runSafely();
        schedule(hour);
    }, delay);
    timer.unref();
    appLogger.info(`[department-orders-completion-cron] Next run scheduled in ${Math.round(delay / 60000)} minutes.`);
}

export function startDepartmentOrdersCompletionCron(): void {
    if (!departmentOrdersCompletionConfig.enabled) {
        appLogger.info('[department-orders-completion-cron] Cron is disabled.');
        return;
    }

    if (departmentOrdersCompletionConfig.runOnStartup) void runSafely();
    schedule(departmentOrdersCompletionConfig.hour);
}

export function stopDepartmentOrdersCompletionCron(): void {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
}
