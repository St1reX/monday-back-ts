import type { WarehouseOrderPackage } from '@prisma/client';

import { orderSocketEvents } from '../../modules/orders/sockets/ordersSocketEvents.const.js';
import { packageSocketEvents } from '../../modules/package/sockets/packageSocketEvents.const.js';
import { appLogger } from '../../config/logger/appLogger.js';
import { prisma } from '../../config/prisma.js';
import { GlsClient } from '../../infrastructure/integrations/gls/gls.client.js';
import { InpostClient } from '../../infrastructure/integrations/inpost/inpost.client.js';
import { contractorCouriers } from '../../modules/contractors/constants/contractorCouriers.const.js';
import {
    warehouseOrderStatusCodes,
    warehouseOrderTypes,
} from '../../modules/warehouse/constants/warehouse.const.js';
import { WarehouseOrdersRepository } from '../../modules/warehouse/repository/warehouseOrders.repository.js';
import { lockWarehouseOrder } from '../../modules/warehouse/repository/warehouseOrder.lock.js';
import {
    broadcastWarehouseChange,
    broadcastWarehouseDepartmentOrdersChange,
} from '../../modules/warehouse/sockets/warehouseSockets.js';

const packageCarrierPickupConfig = {
    enabled: true,
    hour: 23,
    timeZone: 'Europe/Warsaw',
} as const;

type CarrierPickupPackage = Pick<WarehouseOrderPackage, 'id' | 'trackingNumber' | 'labelProvider'>;

const warehouseOrdersRepository = new WarehouseOrdersRepository();
const inpostClient = new InpostClient();
const glsClient = new GlsClient();

async function findOrdersForCarrierPickup() {
    return prisma.warehouseOrder.findMany({
        where: {
            archivedAt: null,
            orderType: warehouseOrderTypes.small,
            noContainers: false,
            workflowStatus: { code: warehouseOrderStatusCodes.waitingForTransport },
            packages: { some: { trackingNumber: { not: null }, labelProvider: { not: null } } },
        },
        select: {
            id: true,
            packages: {
                where: { pickedUpByCarrierAt: null, trackingNumber: { not: null }, labelProvider: { not: null } },
                select: { id: true, trackingNumber: true, labelProvider: true },
                orderBy: { id: 'asc' },
            },
        },
        orderBy: { id: 'asc' },
    });
}

async function confirmPickupsAndArchive(
    orderId: number,
    packages: CarrierPickupPackage[],
    pickupDate: Date,
    shippedStatusId: number,
) {
    return prisma.$transaction(async (transaction) => {
        await lockWarehouseOrder(transaction, orderId);
        // Recheck eligibility after the carrier requests, before saving their results.
        const order = await transaction.warehouseOrder.findFirst({
            where: {
                id: orderId,
                archivedAt: null,
                orderType: warehouseOrderTypes.small,
                noContainers: false,
                workflowStatus: { code: warehouseOrderStatusCodes.waitingForTransport },
            },
            select: { statusId: true },
        });
        if (!order) return { updatedPackages: 0, archivedOrder: null };

        let updatedPackages = 0;
        for (const shipmentPackage of packages) {
            // A regenerated label must not inherit pickup confirmation for the old shipment.
            const result = await transaction.warehouseOrderPackage.updateMany({
                where: {
                    id: shipmentPackage.id,
                    warehouseOrderId: orderId,
                    trackingNumber: shipmentPackage.trackingNumber,
                    labelProvider: shipmentPackage.labelProvider,
                    pickedUpByCarrierAt: null,
                },
                data: { pickedUpByCarrierAt: pickupDate },
            });
            updatedPackages += result.count;
        }

        const archived = await transaction.warehouseOrder.updateMany({
            where: {
                id: orderId,
                archivedAt: null,
                // Archive only if the order still has the verified WAITING_FOR_TRANSPORT status.
                statusId: order.statusId,
                packages: { some: {}, every: { pickedUpByCarrierAt: { not: null } } },
            },
            data: { archivedAt: new Date(), statusId: shippedStatusId },
        });
        if (!archived.count) return { updatedPackages, archivedOrder: null };

        // Keep the same archive behavior as manual shipment of a warehouse order.
        await transaction.order.updateMany({
            where: { sourceWarehouseOrderId: orderId },
            data: { isArchived: true },
        });
        const archivedOrder = await transaction.warehouseOrder.findUniqueOrThrow({
            where: { id: orderId },
            select: {
                id: true,
                departmentOrders: { select: { id: true, department: { select: { slug: true } } } },
            },
        });
        return { updatedPackages, archivedOrder };
    });
}

async function synchronizeCarrierPickups(date: string): Promise<void> {
    const shippedStatus = await warehouseOrdersRepository.findOrderStatusByCode(warehouseOrderStatusCodes.shipped);
    if (!shippedStatus) throw new Error('Brakuje aktywnego statusu SHIPPED zamówień magazynowych.');

    const orders = await findOrdersForCarrierPickup();
    let pickedUpCount = 0;
    let archivedCount = 0;
    const pickupDate = new Date(`${date}T00:00:00.000Z`);
    for (const order of orders) {
        const pickedUpPackages: CarrierPickupPackage[] = [];
        for (const shipmentPackage of order.packages) {
            const trackingNumber = shipmentPackage.trackingNumber?.trim();
            if (!trackingNumber) continue;
            try {
                let pickedUp = false;
                if (shipmentPackage.labelProvider === contractorCouriers.inpost) {
                    pickedUp = await inpostClient.hasBeenPickedUpByCarrier(trackingNumber);
                } else if (shipmentPackage.labelProvider === contractorCouriers.gls) {
                    pickedUp = await glsClient.hasBeenPickedUpByCarrier(trackingNumber);
                }
                if (pickedUp) pickedUpPackages.push(shipmentPackage);
            } catch (error) {
                appLogger.error(`[package-carrier-pickup] Package ${shipmentPackage.id}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }

        try {
            const result = await confirmPickupsAndArchive(order.id, pickedUpPackages, pickupDate, shippedStatus.id);
            pickedUpCount += result.updatedPackages;
            if (result.updatedPackages) {
                broadcastWarehouseChange({ eventName: packageSocketEvents.changed, warehouseOrderId: order.id, actor: null });
            }
            if (result.archivedOrder) {
                archivedCount += 1;
                broadcastWarehouseDepartmentOrdersChange({
                    eventName: orderSocketEvents.ordersChanged,
                    warehouseOrderId: order.id,
                    departmentOrders: result.archivedOrder.departmentOrders.map((item) => ({ id: item.id, departmentSlug: item.department.slug })),
                    actor: null,
                });
            }
        } catch (error) {
            appLogger.error(`[package-carrier-pickup] Order ${order.id}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    appLogger.info(`[package-carrier-pickup] Confirmed ${pickedUpCount} pickups; archived ${archivedCount} orders.`);
}

const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: packageCarrierPickupConfig.timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
let timer: NodeJS.Timeout | null = null;
let stopped = true;
let isRunning = false;

function getLocalDate(date: Date) {
    const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
    return {
        year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
        hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second),
    };
}

function getNextRun(): Date {
    const now = new Date();
    const local = getLocalDate(now);
    const target = Date.UTC(local.year, local.month - 1, local.day, packageCarrierPickupConfig.hour);
    const toUtc = (timestamp: number): number => {
        const parts = getLocalDate(new Date(timestamp));
        const offset = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - timestamp;
        return timestamp - offset;
    };
    const today = toUtc(target);
    return new Date(today > now.getTime() ? today : toUtc(target + 24 * 60 * 60 * 1000));
}

function schedule(): void {
    if (stopped) return;
    const nextRun = getNextRun();
    timer = setTimeout(async () => {
        const local = getLocalDate(new Date());
        try {
            // Do not backdate a run delayed by suspension or execute twice in one process.
            if (!isRunning && local.hour === packageCarrierPickupConfig.hour) {
                isRunning = true;
                const date = `${local.year}-${String(local.month).padStart(2, '0')}-${String(local.day).padStart(2, '0')}`;
                await synchronizeCarrierPickups(date);
            }
        } catch (error) {
            appLogger.error(`[package-carrier-pickup] Failed: ${error instanceof Error ? error.message : String(error)}`);
        } finally {
            isRunning = false;
            schedule();
        }
    }, nextRun.getTime() - Date.now());
    timer.unref();
    appLogger.info(`[package-carrier-pickup] Next run: ${nextRun.toISOString()} (23:00 Europe/Warsaw).`);
}

export function startPackageCarrierPickupCron(): void {
    if (!packageCarrierPickupConfig.enabled || !stopped) return;
    stopped = false;
    schedule();
}

export function stopPackageCarrierPickupCron(): void {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = null;
}
