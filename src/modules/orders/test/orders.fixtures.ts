import type { WorkflowStatus } from '@prisma/client';
import type { AppUser } from '../../../types/appUser.types.js';
import type { OrderItemWithDetails } from '../repository/orderItems.repository.js';
import type { OrderReadySummary, OrdersRepository, OrderWithDetails } from '../repository/orders.repository.js';
import type { CuttingPalletWithDetails } from '../repository/cuttingPallets.repository.js';

export const testDate = new Date('2026-01-01T10:00:00.000Z');
export const user: AppUser = {
    id: 1, username: 'jan', avatar: null, accessVersion: 1, role: null,
    access: { departments: [{ departmentId: 1, departmentSlug: 'production', departmentName: 'Produkcja' }], modules: [] },
};

export function makeStatus(overrides: Partial<WorkflowStatus> = {}): WorkflowStatus {
    return {
        id: 5, scope: 'department_item', code: 'DONE', label: 'Ukończone', color: null, icon: null,
        sortOrder: 0, isDefault: false, isCutStatus: false, isTerminal: true,
        isArchiveStatus: false, active: true, departmentId: 1,
        createdAt: testDate, updatedAt: testDate, ...overrides,
    };
}

export function makeOrder(overrides: Partial<OrderWithDetails> = {}): OrderWithDetails {
    return {
        id: 1, departmentId: 1, contractorId: null, sourceWarehouseOrderId: 20,
        statusId: null, type: 'standard', name: 'Zamówienie 1', company: null,
        isArchived: false, dateFrom: null, dateTo: null, notes: null,
        createdAt: testDate, updatedAt: testDate,
        department: { id: 1, slug: 'production', name: 'Produkcja', shortcut: 'PRO' },
        contractor: null, workflowStatus: null,
        sourceWarehouseOrder: { orderType: 'BULK', orderNumber: 'MAG-20', noContainers: false },
        _count: { items: 1 }, ...overrides,
    };
}

export function makeItem(overrides: Partial<OrderItemWithDetails> = {}): OrderItemWithDetails {
    return {
        id: 2, orderId: 1, productId: 3, palletId: 10, laserId: 4, laserStatusId: 5,
        sourceWarehouseOrderItemId: 30, statusId: null, quantity: 10, stockBufferQuantity: 0,
        notes: null, sortOrder: 0, cutAt: null, finishedAt: null, assignedToId: null, finishedById: null,
        createdAt: testDate, updatedAt: testDate,
        product: {
            id: 3, skuCode: 'SKU-3', model: 'Model', manualDimensions: null,
            thumbnailPath: null, imagePath: null, weightKg: null, assignedToId: null, assignedTo: null,
        },
        laser: { id: 4, name: 'Laser' }, workflowStatus: null,
        laserWorkflowStatus: makeStatus({ code: 'LASER_WAITING', scope: 'laser', isTerminal: false }),
        finishedBy: null, assignedTo: null, sourceWarehouseOrderItem: { id: 30, warehouseOrderId: 20 },
        ...overrides,
    };
}

export function makeReadyOrder(overrides: Partial<OrderReadySummary> = {}): OrderReadySummary {
    return {
        ...makeOrder(), items: [makeItem({ workflowStatus: makeStatus() })],
        palletAssignments: [], ...overrides,
    };
}

export function makeVisiblePallet(): Awaited<ReturnType<OrdersRepository['findVisiblePallets']>>[number] {
    return {
        id: 10, warehouseOrderId: 20, ownerDepartmentId: 1, ownerUserId: null,
        pickedUpById: null, deliveredById: null, statusId: 5, name: 'P01', type: null,
        shipmentId: null, weight: null, extraWeight: null, manualWeightKg: null, ready: false,
        readyForTransportAt: null, pickedUpAt: null, deliveredAt: null, finishedAt: null, sortOrder: 0,
        workflowStatus: makeStatus({ code: 'in_progress', scope: 'pallet', isTerminal: false }),
    };
}

export function makeCuttingPallet(overrides: Partial<CuttingPalletWithDetails> = {}): CuttingPalletWithDetails {
    return {
        id: 10, orderId: 1, departmentId: 1, name: 'Paleta 1', person: null, sortOrder: 0,
        createdAt: testDate, updatedAt: testDate, items: [], ...overrides,
    };
}
