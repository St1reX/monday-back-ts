import moment from '../../../shared/utils/date/formatDate.js';
import { toLocationResponse } from '../../locations/mappers/location.mapper.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { ActiveDriverTransport, DriverTransportWithDetails } from '../repository/driverTransports.repository.js';
import type { ActiveDriverTransportResponse, DriverTransportResponse } from '../types/responses/driverTransports.response.types.js';

export function toDriverTransportResponse(transport: DriverTransportWithDetails): DriverTransportResponse {
    return {
        id: transport.id,
        source: transport.source,
        type: transport.type,
        departmentId: transport.departmentId,
        department: transport.department,
        triggerId: transport.triggerId,
        status: toStatusResponse(transport.workflowStatus),
        createdById: transport.createdById,
        creator: transport.creator,
        driverId: transport.driverId,
        driver: transport.driver,
        pickupWarehouseId: transport.pickupWarehouseId,
        pickupProductionSiteId: transport.pickupProductionSiteId,
        deliveryWarehouseId: transport.deliveryWarehouseId,
        deliveryProductionSiteId: transport.deliveryProductionSiteId,
        pickupWarehouse: transport.pickupWarehouse ? toLocationResponse(transport.pickupWarehouse) : null,
        pickupProductionSite: transport.pickupProductionSite ? toLocationResponse(transport.pickupProductionSite) : null,
        deliveryWarehouse: transport.deliveryWarehouse ? toLocationResponse(transport.deliveryWarehouse) : null,
        deliveryProductionSite: transport.deliveryProductionSite ? toLocationResponse(transport.deliveryProductionSite) : null,
        notes: transport.notes,
        weightKg: transport.weightKg,
        pallets: transport.pallets.map(({ pallet, weightKg, releasedAt }) => ({
            id: pallet.id, name: pallet.name, type: pallet.type, weightKg, status: toStatusResponse(pallet.workflowStatus),
            releasedAt: releasedAt?.toISOString() ?? null,
        })),
        orderItems: transport.orderItems.map(({ orderItemId, orderItem, quantity, releasedAt }) => ({
            id: orderItemId, orderId: orderItem.orderId, skuCode: orderItem.product.skuCode,
            name: orderItem.product.model, quantity, releasedAt: releasedAt?.toISOString() ?? null,
        })),
        shortages: transport.shortages.map(({ shortageId, shortage, transportType, quantity, releasedAt }) => ({
            id: shortageId, departmentId: shortage.departmentId, skuCode: shortage.product?.skuCode ?? null,
            name: shortage.product?.model ?? shortage.productName, quantity, stage: transportType,
            releasedAt: releasedAt?.toISOString() ?? null,
        })),
        acceptedAt: transport.acceptedAt ? moment(transport.acceptedAt).toISOString() : null,
        pickedUpAt: transport.pickedUpAt ? moment(transport.pickedUpAt).toISOString() : null,
        deliveredAt: transport.deliveredAt ? moment(transport.deliveredAt).toISOString() : null,
        createdAt: moment(transport.createdAt).toISOString(),
        updatedAt: moment(transport.updatedAt).toISOString(),
    };
}
export function toActiveDriverTransportResponse(transport: ActiveDriverTransport): ActiveDriverTransportResponse {
    return {
        id: transport.id,
        creator: transport.creator,
        source: transport.source,
        type: transport.type,
        pickup: transport.pickupWarehouse
            ? { ...transport.pickupWarehouse, kind: 'warehouse' }
            : transport.pickupProductionSite ? { ...transport.pickupProductionSite, kind: 'production-site' } : null,
        delivery: transport.deliveryWarehouse
            ? { ...transport.deliveryWarehouse, kind: 'warehouse' }
            : transport.deliveryProductionSite ? { ...transport.deliveryProductionSite, kind: 'production-site' } : null,
        notes: transport.notes,
        palletCount: transport._count.pallets,
        orderItemCount: transport._count.orderItems,
        shortageCount: transport._count.shortages,
        status: transport.workflowStatus,
        createdAt: transport.createdAt.toISOString(),
    };
}
