import moment from '../../../shared/utils/date/formatDate.js';
import { toLocationResponse } from '../../locations/mappers/location.mapper.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { DriverTransportWithDetails } from '../repository/driverTransports.repository.js';
import type { DriverTransportResponse } from '../types/responses/driverTransports.response.types.js';

export function toDriverTransportResponse(transport: DriverTransportWithDetails): DriverTransportResponse {
    return {
        id: transport.id,
        source: transport.source,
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
        pallets: transport.pallets.map(({ pallet, weightKg }) => ({
            id: pallet.id, name: pallet.name, type: pallet.type, weightKg, status: toStatusResponse(pallet.workflowStatus),
        })),
        acceptedAt: transport.acceptedAt ? moment(transport.acceptedAt).toISOString() : null,
        pickedUpAt: transport.pickedUpAt ? moment(transport.pickedUpAt).toISOString() : null,
        deliveredAt: transport.deliveredAt ? moment(transport.deliveredAt).toISOString() : null,
        createdAt: moment(transport.createdAt).toISOString(),
        updatedAt: moment(transport.updatedAt).toISOString(),
    };
}
