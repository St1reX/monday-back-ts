import { getPalletTotalWeightKg } from '../../pallets/utils/palletWeight.js';
import type { DriverTransportCargoRepository } from '../repository/driverTransportCargo.repository.js';
import type {
    DriverCargoLaserResponse,
    DriverCargoOrderResponse,
    DriverTransportCargoResponse,
} from '../types/responses/driverTransportCargo.response.types.js';

export function toDriverCargoOrderResponse(
    order: Awaited<ReturnType<DriverTransportCargoRepository['findSelectableOrders']>>[number],
): DriverCargoOrderResponse {
    return {
        id: order.id,
        name: order.name,
        company: order.company ?? order.contractor?.name ?? null,
        dateTo: order.dateTo?.toISOString() ?? null,
        department: order.department,
        warehouseOrder: order.sourceWarehouseOrder
            ? {
                  id: order.sourceWarehouseOrder.id,
                  orderNumber: order.sourceWarehouseOrder.orderNumber,
                  company: order.sourceWarehouseOrder.company,
                  dateTo: order.sourceWarehouseOrder.dateTo?.toISOString() ?? null,
              }
            : null,
        pallets: toDriverTransportCargoResponse({
            pallets: order.palletAssignments.map((assignment) => assignment.pallet),
            orderItems: [],
            shortages: [],
        }),
    };
}

export function toDriverCargoLaserResponse(
    laser: Awaited<ReturnType<DriverTransportCargoRepository['findSelectableLasers']>>[number],
): DriverCargoLaserResponse {
    return {
        id: laser.id,
        name: laser.name,
        productionSiteId: laser.productionSiteId,
        productionSiteName: laser.productionSite?.name ?? null,
    };
}

export function toDriverTransportCargoResponse(
    cargo: Awaited<ReturnType<DriverTransportCargoRepository['findSelectableCargo']>>,
): DriverTransportCargoResponse[] {
    return [
        ...cargo.pallets.map((pallet) => ({
            kind: 'pallet' as const,
            id: pallet.id,
            name: pallet.name,
            skuCode: null,
            quantity: 1,
            orderId: null,
            weightKg: getPalletTotalWeightKg(
                pallet,
                [...pallet.items, ...pallet.warehouseItems].reduce(
                    (sum, item) => sum + (item.product.weightKg ?? 0) * item.quantity,
                    0,
                ),
            ),
        })),
        ...cargo.orderItems.map((item) => ({
            kind: 'order_item' as const,
            id: item.id,
            name: item.product.model,
            skuCode: item.product.skuCode,
            quantity: item.quantity,
            orderId: item.orderId,
            weightKg: null,
        })),
        ...cargo.shortages.map((shortage) => ({
            kind: 'shortage' as const,
            id: shortage.id,
            name: shortage.product?.model ?? shortage.productName,
            skuCode: shortage.product?.skuCode ?? shortage.skuCode,
            quantity: shortage.quantity,
            orderId: null,
            weightKg: null,
        })),
    ];
}
