import type { OrderContractor, WorkflowStatus } from '@prisma/client';
import type { WarehousePackageItem, WarehousePackageWithDetails, WarehouseSmallOrder } from '../repository/package.repository.js';

export const testDate = new Date('2026-01-01T10:00:00.000Z');
export function makeStatus(overrides: Partial<WorkflowStatus> = {}): WorkflowStatus {
    return {
        id: 5, scope: 'warehouse_package', code: 'NOT_READY', label: 'Niegotowa', color: null, icon: null,
        sortOrder: 0, isDefault: false, isCutStatus: false, isTerminal: false, isArchiveStatus: false,
        active: true, departmentId: null, createdAt: testDate, updatedAt: testDate, ...overrides,
    };
}
export function makeOrder(overrides: Partial<WarehouseSmallOrder> = {}): WarehouseSmallOrder {
    return { id: 20, orderNumber: 'MAG-20', contractorId: 1, orderType: 'SMALL', noContainers: false, workflowStatus: { code: 'COLLECTING' }, ...overrides };
}
export function makeItem(overrides: Partial<WarehousePackageItem> = {}): WarehousePackageItem {
    return {
        id: 30, warehouseOrderId: 20, productId: 3, palletId: null, packageId: null, statusId: 5,
        errorReason: null, quantity: 3, sortOrder: 0, createdAt: testDate, updatedAt: testDate,
        workflowStatus: makeStatus({ code: 'COLLECTED', scope: 'warehouse_item', isTerminal: true }),
        product: {
            id: 3, skuCode: 'SKU-3', model: 'Model', warehousePosition: null, weightKg: 2,
            heightCm: 10, lengthCm: 20, widthCm: 15, department: { id: 1, slug: 'production', name: 'Produkcja' },
        }, ...overrides,
    };
}
export function makePackage(overrides: Partial<WarehousePackageWithDetails> = {}): WarehousePackageWithDetails {
    return {
        id: 10, warehouseOrderId: 20, statusId: 5, name: 'P01', weightKg: null,
        labelProvider: null, shipmentId: null, trackingNumber: null, pickedUpByCarrierAt: null,
        labelPath: null, labelCreatedAt: null, errors: [], printJobId: null, printedAt: null,
        sortOrder: 0, createdAt: testDate, updatedAt: testDate, workflowStatus: makeStatus(),
        items: [makeItem({ packageId: 10 })], ...overrides,
    };
}
export function makeContractor(overrides: Partial<OrderContractor> = {}): OrderContractor {
    return {
        id: 1, name: 'Kontrahent', photo: null, email: 'test@example.com', phone: '123456789',
        street: 'Testowa', buildingNumber: '1', city: 'Warszawa', postalCode: '00-001', country: 'PL',
        latitude: null, longitude: null, preferredCourier: 'gls', active: true, sortOrder: 0,
        createdAt: testDate, updatedAt: testDate, ...overrides,
    };
}
