import { WarehouseOrderType } from '@prisma/client';

import { driverTransportSocketEvents } from '../../modules/drivers/sockets/driversSocketEvents.const.js';
import { orderSocketEvents } from '../../modules/orders/sockets/ordersSocketEvents.const.js';
import { appLogger } from '../../config/logger/appLogger.js';
import { prisma } from '../../config/prisma.js';
import { orderStatusCodes, orderStatusScope } from '../../modules/orders/constants/orders.const.js';
import {
    palletStatusCodes,
    palletStatusScope,
} from '../../modules/pallets/constants/pallets.const.js';
import { warehouseOrderStatusCodes } from '../../modules/warehouse/constants/warehouse.const.js';
import { lockWarehouseOrder } from '../../modules/warehouse/repository/warehouseOrder.lock.js';
import { broadcastWarehouseChange } from '../../modules/warehouse/sockets/warehouseSockets.js';
import { broadcastOrderReadyForWarehouse } from '../../modules/orders/sockets/orderSockets.js';
import { broadcastDriverTransportChange } from '../../modules/drivers/sockets/driversSockets.js';
import { DriverTriggersRepository } from '../../modules/drivers/repository/driverTriggers.repository.js';
import { DriverAutomationService } from '../../modules/drivers/services/driverAutomation.service.js';
import { OrdersRepository } from '../../modules/orders/repository/orders.repository.js';
import { departmentOrdersCompletionConfig } from './departmentOrdersCompletion.config.js';

const driverTriggersRepository = new DriverTriggersRepository();
const driverAutomationService = new DriverAutomationService();
const ordersRepository = new OrdersRepository();
const URGENT_ACTION_TITLE = 'Wymagana pilna akcja';

type DepartmentOrderCandidate = {
    id: number;
    name: string | null;
    departmentId: number;
    department: { name: string; notificationRecipientUserId: number | null };
    sourceWarehouseOrder: {
        id: number;
        orderNumber: string;
        orderType: WarehouseOrderType;
        noContainers: boolean | null;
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
    return order.sourceWarehouseOrder.orderType === WarehouseOrderType.BULK && !order.sourceWarehouseOrder.noContainers;
}

function requiresAutomaticPallet(order: DepartmentOrderCandidate): boolean {
    return order.sourceWarehouseOrder.orderType === WarehouseOrderType.BULK && order.sourceWarehouseOrder.noContainers === true;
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
            sourceWarehouseOrder: {
                select: {
                    id: true,
                    orderNumber: true,
                    orderType: true,
                    noContainers: true,
                },
            },
        },
        orderBy: { id: 'asc' },
    }) as Promise<DepartmentOrderCandidate[]>;
}

async function findStatusIds(): Promise<{
    orderStatusId: number;
    palletStatusId: number;
    palletInProgressStatusId: number;
}> {
    const [orderStatus, palletStatus, palletInProgressStatus] = await Promise.all([
        prisma.workflowStatus.findFirst({
            where: { scope: orderStatusScope, code: orderStatusCodes.sentToWarehouse, active: true, departmentId: null },
            select: { id: true },
        }),
        prisma.workflowStatus.findFirst({
            where: { scope: palletStatusScope, code: palletStatusCodes.waitingForDriverPickup, active: true, departmentId: null },
            select: { id: true },
        }),
        prisma.workflowStatus.findFirst({
            where: { scope: palletStatusScope, code: palletStatusCodes.inProgress, active: true, departmentId: null },
            select: { id: true },
        }),
    ]);

    if (!orderStatus || !palletStatus || !palletInProgressStatus) {
        throw new Error('Brakuje statusu wymaganego przez cron automatycznego kończenia zamówień działowych.');
    }

    return {
        orderStatusId: orderStatus.id,
        palletStatusId: palletStatus.id,
        palletInProgressStatusId: palletInProgressStatus.id,
    };
}

async function completeOrder(order: DepartmentOrderCandidate, statusIds: Awaited<ReturnType<typeof findStatusIds>>): Promise<boolean> {
    const createdTransports = await driverTriggersRepository.withDepartmentTransaction(order.departmentId, async (transaction) => {
        await lockWarehouseOrder(transaction, order.sourceWarehouseOrder.id);
        const currentOrder = await transaction.order.findFirst({
            where: {
                id: order.id,
                departmentId: order.departmentId,
                isArchived: false,
                workflowStatus: { isTerminal: false },
                sourceWarehouseOrder: { workflowStatus: { code: warehouseOrderStatusCodes.inProductionShortages } },
                items: { some: {}, every: { workflowStatus: { isTerminal: true } } },
            },
            select: { id: true },
        });
        if (!currentOrder) return null;

        const confirmationInput = {
            orderId: order.id,
            orderStatusId: statusIds.orderStatusId,
            warehouseItemStatusId: null,
            sourceWarehouseOrderItemIds: [],
        };
        if (requiresAutomaticPallet(order)) {
            await ordersRepository.markReadyForWarehouseWithoutPallets({
                ...confirmationInput,
                departmentId: order.departmentId,
                departmentPalletPrefix: 'CRON',
                sourceWarehouseOrderId: order.sourceWarehouseOrder.id,
                palletInProgressStatusId: statusIds.palletInProgressStatusId,
                palletWaitingForPickupStatusId: statusIds.palletStatusId,
            }, transaction);
        } else {
            await ordersRepository.markReadyForWarehouse(confirmationInput, transaction);
        }
        return driverAutomationService.createTransports(transaction, {
            departmentId: order.departmentId,
            createdById: null,
            flushOrderId: order.id,
        });
    });
    if (createdTransports === null) return false;
    for (const transport of createdTransports) {
        broadcastDriverTransportChange({
            eventName: driverTransportSocketEvents.created,
            transport,
            actor: null,
        });
    }
    broadcastOrderReadyForWarehouse(order.id, null);
    broadcastWarehouseChange({
        eventName: orderSocketEvents.ordersChanged,
        warehouseOrderId: order.sourceWarehouseOrder.id,
        departmentOrderIds: [order.id],
        actor: null,
    });
    return true;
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

    let completedCount = 0;
    for (const order of automaticOrders) {
        if (await completeOrder(order, statusIds)) completedCount += 1;
    }

    appLogger.info(
        `[department-orders-completion-cron] Completed ${completedCount} orders and created ${announcementsCreated} announcements.`,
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
