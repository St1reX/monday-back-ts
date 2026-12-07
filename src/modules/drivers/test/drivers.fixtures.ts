import type { WorkflowStatus } from '@prisma/client';
import type { AppUser } from '../../../types/appUser.types.js';
import type { DriverTriggerWithDetails, DriverTriggersRepository } from '../repository/driverTriggers.repository.js';
import type { DriverTransportWithDetails } from '../repository/driverTransports.repository.js';
import type { DriverTransportCargoRepository, PendingDriverPallet } from '../repository/driverTransportCargo.repository.js';
import type { AddDriverTriggerRequest } from '../types/requests/driverTriggers.request.types.js';
import type { AddManualDriverTransportRequest } from '../types/requests/driverTransports.request.types.js';
import type { DriverTransportCreationService } from '../services/driverTransportCreation.service.js';

export const testDate = new Date('2026-12-07T09:00:00.000Z'); // Poniedziałek, 10:00 w Warszawie.
export const startedAt = new Date('2026-12-07T08:00:00.000Z');
export const user: AppUser = {
    id: 1, username: 'jan', avatar: null, accessVersion: 1, role: { id: 1, slug: 'driver', name: 'Kierowca' },
    access: { departments: [{ departmentId: 1, departmentSlug: 'production', departmentName: 'Produkcja' }], modules: [] },
};
export const manager: AppUser = { ...user, role: null, access: { departments: [], modules: [{ moduleId: 1, moduleSlug: 'drivers', moduleName: 'Kierowcy', accessLevel: 'manage' }] } };

export function makeStatus(overrides: Partial<WorkflowStatus> = {}): WorkflowStatus {
    return {
        id: 5, scope: 'driver_transport', code: 'pending', label: 'Oczekujący', color: null, icon: null,
        sortOrder: 0, isDefault: false, isCutStatus: false, isTerminal: false, isArchiveStatus: false,
        active: true, departmentId: null, createdAt: testDate, updatedAt: testDate, ...overrides,
    };
}
export function makeTriggerInput(overrides: Partial<AddDriverTriggerRequest> = {}): AddDriverTriggerRequest {
    return {
        type: 'container', isCronTrigger: false, name: 'Transport palet', active: true, priority: 1,
        departmentId: 1, contractorId: null, laserId: null, scheduleDays: [1], scheduleTimes: ['10:00'],
        pickupWarehouseId: null, pickupProductionSiteId: 1, deliveryWarehouseId: 2, deliveryProductionSiteId: null,
        maxPallets: 2, maxWeightKg: null, ...overrides,
    };
}
export function makeTrigger(overrides: Partial<DriverTriggerWithDetails> = {}): DriverTriggerWithDetails {
    return {
        ...makeTriggerInput(), id: 1, scheduleChangedAt: new Date('2026-12-01T08:00:00.000Z'),
        lastScheduledSlot: null, lastScheduledAt: null, lastScheduledTransportCount: 0,
        createdAt: testDate, updatedAt: testDate, laser: null,
        department: { id: 1, slug: 'production', name: 'Produkcja' }, contractor: null,
        pickupWarehouse: null, pickupProductionSite: { id: 1, slug: 'site', name: 'Produkcja' },
        deliveryWarehouse: { id: 2, slug: 'warehouse', name: 'Magazyn' }, deliveryProductionSite: null, ...overrides,
    };
}
export type ScheduledTrigger = Parameters<Parameters<DriverTriggersRepository['withScheduledTriggerTransaction']>[1]>[1];
export function makeScheduledTrigger(overrides: Partial<ScheduledTrigger> = {}): ScheduledTrigger {
    return { ...makeTrigger({ isCronTrigger: true }), department: { active: 1 }, contractor: null, laser: null, pickupWarehouse: null, deliveryWarehouse: { active: 1 }, ...overrides };
}
export function makePendingPallet(overrides: Partial<PendingDriverPallet> = {}): PendingDriverPallet {
    return {
        id: 10, type: 'EuPaleta', manualWeightKg: 10, extraWeight: null,
        assignments: [{ order: { id: 20, contractorId: 1, company: null } }], items: [], warehouseItems: [], ...overrides,
    };
}
type AvailableCargo = Awaited<ReturnType<DriverTransportCargoRepository['findAvailableCargo']>>;
export function makeCargoPallet(overrides: Partial<AvailableCargo['pallets'][number]> = {}): AvailableCargo['pallets'][number] {
    return { id: 10, type: 'EuPaleta', manualWeightKg: 10, extraWeight: null, ownerDepartment: { slug: 'production' }, items: [], warehouseItems: [], ...overrides };
}
export function makeTransport(overrides: Partial<DriverTransportWithDetails> = {}): DriverTransportWithDetails {
    return {
        id: 30, source: 'manual', type: 'container', departmentId: 1, triggerId: null, statusId: 5,
        createdById: 1, driverId: null, pickupWarehouseId: null, pickupProductionSiteId: 1,
        deliveryWarehouseId: 2, deliveryProductionSiteId: null, notes: null, weightKg: 10,
        acceptedAt: null, pickedUpAt: null, deliveredAt: null, createdAt: testDate, updatedAt: testDate,
        department: { id: 1, slug: 'production', name: 'Produkcja' }, workflowStatus: makeStatus(),
        creator: { id: 1, username: 'jan' }, driver: null,
        pickupWarehouse: null, pickupProductionSite: null, deliveryWarehouse: null, deliveryProductionSite: null,
        pallets: [{
            transportId: 30, transportType: 'container', palletId: 10, weightKg: 10, releasedAt: null,
            pallet: { id: 10, name: 'P01', type: 'EuPaleta', workflowStatus: makeStatus({ scope: 'pallet', code: 'waiting_for_driver_pickup' }), warehouseOrderId: 20, assignments: [{ orderId: 20 }] },
        }],
        orderItems: [], shortages: [], ...overrides,
    };
}
export function makeManualInput(overrides: Partial<AddManualDriverTransportRequest> = {}): AddManualDriverTransportRequest {
    return {
        type: 'container', departmentId: 1, pickupWarehouseId: null, pickupProductionSiteId: 1,
        deliveryWarehouseId: 2, deliveryProductionSiteId: null, notes: null, weightKg: null,
        palletIds: [10], orderItemIds: [], shortageIds: [], ...overrides,
    };
}
export function makeCreationData(overrides: Partial<Parameters<DriverTransportCreationService['createTransport']>[1]> = {}): Parameters<DriverTransportCreationService['createTransport']>[1] {
    return {
        type: 'container', source: 'manual', departmentId: 1, triggerId: null, createdById: 1,
        pickupWarehouseId: null, pickupProductionSiteId: 1, deliveryWarehouseId: 2,
        deliveryProductionSiteId: null, notes: null, weightKg: null, ...overrides,
    };
}
export function makeTransportItem(quantity = 5): DriverTransportWithDetails['orderItems'][number] {
    return { transportId: 30, transportType: 'cut_parts', orderItemId: 2, quantity, releasedAt: null, orderItem: { orderId: 20, product: { skuCode: 'SKU-3', model: 'Model' } } };
}
