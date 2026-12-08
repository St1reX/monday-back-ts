import type { WorkflowStatus } from '@prisma/client';
import type { AppUser } from '../../../types/appUser.types.js';
import type { ErrorWarehouseItemWithDetails } from '../repository/warehouseItems.repository.js';
import type { WarehouseOrderForMerge, WarehouseOrdersRepository, WarehouseOrderWithDetails } from '../repository/warehouseOrders.repository.js';
import type { PublicWarehouseOrder } from '../repository/warehousePublic.repository.js';
import type { CreateWarehouseOrderRequest, WarehouseOrderImportRequest } from '../types/requests/warehouseOrders.request.types.js';

export const testDate = new Date('2026-01-01T10:00:00.000Z');
export const user: AppUser = { id: 1, username: 'jan', avatar: null, accessVersion: 1, role: null, access: { departments: [], modules: [] } };

export function makeStatus(overrides: Partial<WorkflowStatus> = {}): WorkflowStatus {
    return {
        id: 5, scope: 'warehouse_order', code: 'NEW', label: 'Nowe', color: null, icon: null,
        sortOrder: 0, isDefault: false, isCutStatus: false, isTerminal: false, isArchiveStatus: false,
        active: true, departmentId: null, createdAt: testDate, updatedAt: testDate, ...overrides,
    };
}
export function makeProduct(): Awaited<ReturnType<WarehouseOrdersRepository['findProductsBySkuCodes']>>[number] {
    return { id: 3, skuCode: 'SKU-3', model: 'Model', department: { id: 1, slug: 'production', name: 'Produkcja', shortcut: 'PRO' } };
}
export function makeItem(overrides: Partial<ErrorWarehouseItemWithDetails> = {}): ErrorWarehouseItemWithDetails {
    return {
        id: 30, warehouseOrderId: 20, productId: 3, palletId: null, packageId: null, statusId: 5,
        errorReason: null, quantity: 10, sortOrder: 0, createdAt: testDate, updatedAt: testDate,
        workflowStatus: makeStatus({ scope: 'warehouse_item', code: 'NOT_COLLECTED' }),
        product: { id: 3, skuCode: 'SKU-3', model: 'Model', warehousePosition: null, department: { id: 1, slug: 'production', name: 'Produkcja' } },
        pallet: null, package: null, departmentOrderItems: [],
        warehouseOrder: { id: 20, orderNumber: 'MAG-20', contractorId: 1, dateTo: testDate, noContainers: false, orderType: 'BULK', workflowStatus: { code: 'COLLECTING' } },
        ...overrides,
    };
}
export function makeDepartmentOrder(overrides: Partial<WarehouseOrderWithDetails['departmentOrders'][number]> = {}): WarehouseOrderWithDetails['departmentOrders'][number] {
    return {
        id: 40, departmentId: 1, contractorId: 1, sourceWarehouseOrderId: 20, statusId: 5,
        type: 'standard', name: 'MAG-20-production', company: null, isArchived: false,
        dateFrom: null, dateTo: testDate, notes: null, createdAt: testDate, updatedAt: testDate,
        department: { id: 1, slug: 'production', name: 'Produkcja', color: null },
        workflowStatus: makeStatus({ code: 'ACTIVE', scope: 'department_order' }), items: [], ...overrides,
    };
}
export function makeOrder(overrides: Partial<WarehouseOrderWithDetails> = {}): WarehouseOrderWithDetails {
    return {
        id: 20, orderNumber: 'MAG-20', publicShareToken: 'public-token', contractorId: 1,
        orderType: 'BULK', statusId: 5, distributedAt: null, packingStartedAt: null, readyAt: null,
        archivedAt: null, dateTo: testDate, noContainers: null, invertedPacking: false,
        createdBy: 1, createdAt: testDate, updatedAt: testDate,
        contractor: { name: 'Kontrahent' }, creator: { id: 1, username: 'jan' }, workflowStatus: makeStatus(),
        items: [makeItem()], departmentOrders: [], pallets: [], packages: [],
        _count: { pallets: 0, packages: 0, departmentOrders: 0 }, ...overrides,
    };
}
export function makeMergeOrder(overrides: Partial<WarehouseOrderForMerge> = {}): WarehouseOrderForMerge {
    return { ...makeOrder(), _count: { pallets: 0, packages: 0, departmentOrders: 0, packingSessions: 0 }, ...overrides };
}
export function makePublicOrder(): PublicWarehouseOrder {
    return { ...makeOrder(), items: [], pallets: [], packages: [] };
}
export function makeCreateInput(overrides: Partial<CreateWarehouseOrderRequest> = {}): CreateWarehouseOrderRequest {
    return { contractorId: 1, orderType: 'BULK', dateTo: testDate, noContainers: null, invertedPacking: false, items: [{ productId: 3, quantity: 10 }], ...overrides };
}
export function makeImportInput(overrides: Partial<WarehouseOrderImportRequest> = {}): WarehouseOrderImportRequest {
    return {
        contractorId: 1, orderType: 'BULK', dateTo: '2026-01-10', noContainers: null, invertedPacking: false,
        mapping: { sheetIndex: 0, dataStartRow: 1, skuColumn: 0, quantityColumn: 1, departmentColumn: 2, modelColumn: 3 }, ...overrides,
    };
}
