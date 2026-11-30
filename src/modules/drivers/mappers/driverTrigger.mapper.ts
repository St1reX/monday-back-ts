import moment from '../../../shared/utils/date/formatDate.js';
import type { DriverTriggerWithDetails } from '../repository/driverTriggers.repository.js';
import type { DriverTriggerResponse } from '../types/responses/driverTriggers.response.types.js';

export function toDriverTriggerResponse(trigger: DriverTriggerWithDetails): DriverTriggerResponse {
    return {
        id: trigger.id,
        type: trigger.type,
        isCronTrigger: trigger.isCronTrigger,
        laserId: trigger.laserId,
        laser: trigger.laser,
        scheduleDays: trigger.scheduleDays,
        scheduleTimes: trigger.scheduleTimes,
        lastScheduledAt: trigger.lastScheduledAt?.toISOString() ?? null,
        lastScheduledTransportCount: trigger.lastScheduledTransportCount,
        name: trigger.name,
        active: trigger.active,
        priority: trigger.priority,
        departmentId: trigger.departmentId,
        contractorId: trigger.contractorId,
        pickupWarehouseId: trigger.pickupWarehouseId,
        pickupProductionSiteId: trigger.pickupProductionSiteId,
        deliveryWarehouseId: trigger.deliveryWarehouseId,
        deliveryProductionSiteId: trigger.deliveryProductionSiteId,
        maxPallets: trigger.maxPallets,
        maxWeightKg: trigger.maxWeightKg,
        department: trigger.department,
        contractor: trigger.contractor,
        pickupWarehouse: trigger.pickupWarehouse,
        pickupProductionSite: trigger.pickupProductionSite,
        deliveryWarehouse: trigger.deliveryWarehouse,
        deliveryProductionSite: trigger.deliveryProductionSite,
        createdAt: moment(trigger.createdAt).toISOString(),
        updatedAt: moment(trigger.updatedAt).toISOString(),
    };
}
