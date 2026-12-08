import type { WorkflowStatus } from '@prisma/client';
import type { AppUser } from '../../../types/appUser.types.js';
import type { OrderPalletContext, PalletOrderItemWithPallet, PalletWarehouseItem, PalletWithDetails, WarehousePalletContext } from '../repository/pallets.repository.js';
import type { WarehouseOrderWithDetails } from '../../warehouse/repository/warehouseOrders.repository.js';

export const testDate = new Date('2026-01-01T10:00:00.000Z');
export const user: AppUser = {
    id: 1, username: 'jan', avatar: null, accessVersion: 1, role: null,
    access: { departments: [{ departmentId: 1, departmentSlug: 'production', departmentName: 'Produkcja' }], modules: [] },
};
export function makeStatus(overrides: Partial<WorkflowStatus> = {}): WorkflowStatus {
    return {
        id: 5, scope: 'pallet', code: 'in_progress', label: 'W trakcie', color: null, icon: null,
        sortOrder: 0, isDefault: false, isCutStatus: false, isTerminal: false, isArchiveStatus: false,
        active: true, departmentId: null, createdAt: testDate, updatedAt: testDate, ...overrides,
    };
}
export function makeOrder(overrides: Partial<OrderPalletContext> = {}): OrderPalletContext {
    return {
        id: 1, departmentId: 1, department: { slug: 'production', shortcut: 'PRO' },
        sourceWarehouseOrderId: 20, isArchived: false, workflowStatus: null,
        sourceWarehouseOrder: { orderType: 'BULK', workflowStatus: { code: 'COLLECTING' } }, ...overrides,
    };
}
export function makeWarehouse(overrides: Partial<WarehousePalletContext> = {}): WarehousePalletContext {
    return { id: 20, statusId: 5, orderType: 'BULK', noContainers: false, readyAt: null, workflowStatus: makeStatus({ code: 'COLLECTING' }), ...overrides };
}
export function makePallet(overrides: Partial<PalletWithDetails> = {}): PalletWithDetails {
    return {
        id: 10, warehouseOrderId: 20, ownerDepartmentId: 1, ownerUserId: 1, pickedUpById: null, deliveredById: null,
        statusId: 5, name: 'PRO01', type: 'EuPaleta', shipmentId: null, weight: 25, extraWeight: null,
        manualWeightKg: null, ready: false, readyForTransportAt: null, pickedUpAt: null, deliveredAt: null,
        finishedAt: null, sortOrder: 0, ownerUser: { id: 1, username: 'jan' }, pickedUpBy: null, deliveredBy: null,
        workflowStatus: makeStatus(),
        assignments: [{ palletId: 10, orderId: 1, assignedById: 1, assignedAt: testDate, assignedBy: { id: 1, username: 'jan' } }],
        items: [], warehouseItems: [], ...overrides,
    };
}
export function makeOrderItem(overrides: Partial<PalletOrderItemWithPallet> = {}): PalletOrderItemWithPallet {
    return {
        id: 2, orderId: 1, productId: 3, palletId: null, pallet: null, laserId: null, laserStatusId: 5,
        sourceWarehouseOrderItemId: 30, statusId: 5, quantity: 10, stockBufferQuantity: 0,
        notes: null, sortOrder: 0, cutAt: null, finishedAt: null, assignedToId: null, finishedById: null,
        createdAt: testDate, updatedAt: testDate, product: { id: 3, skuCode: 'SKU-3', model: 'Model', weightKg: 2 },
        order: { department: { id: 1, slug: 'production', name: 'Produkcja' } },
        workflowStatus: makeStatus({ scope: 'department_item', code: 'DONE', isTerminal: true }), ...overrides,
    };
}
export function makeWarehouseItem(overrides: Partial<PalletWarehouseItem> = {}): PalletWarehouseItem {
    return {
        id: 30, warehouseOrderId: 20, productId: 3, palletId: null, packageId: null, statusId: 5,
        errorReason: null, quantity: 10, sortOrder: 0, createdAt: testDate, updatedAt: testDate,
        product: { id: 3, skuCode: 'SKU-3', model: 'Model', weightKg: 2 },
        workflowStatus: makeStatus({ scope: 'warehouse_item', code: 'COLLECTED', isTerminal: true }), ...overrides,
    };
}
export function makeWarehouseOrder(): WarehouseOrderWithDetails {
    return {
        id: 20, orderNumber: 'MAG-20', publicShareToken: 'test-token', contractorId: null, orderType: 'BULK', statusId: 5,
        distributedAt: null, packingStartedAt: null, readyAt: null, archivedAt: null, dateTo: null,
        noContainers: false, invertedPacking: false, createdBy: null, createdAt: testDate, updatedAt: testDate,
        contractor: null, creator: null, workflowStatus: makeStatus({ code: 'WAITING_FOR_TRANSPORT' }),
        items: [], departmentOrders: [], pallets: [], packages: [], _count: { pallets: 0, packages: 0, departmentOrders: 0 },
    };
}
