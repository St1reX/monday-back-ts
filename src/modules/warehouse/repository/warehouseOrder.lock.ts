import type { Prisma } from '@prisma/client';

const warehouseOrderAllocationLockNamespace = 4217;

async function lockAllocation(transaction: Prisma.TransactionClient, key: number): Promise<void> {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${warehouseOrderAllocationLockNamespace}, ${key})`;
}

export async function lockWarehouseOrder(
    transaction: Prisma.TransactionClient,
    warehouseOrderId: number | null,
): Promise<void> {
    if (warehouseOrderId !== null) await lockAllocation(transaction, warehouseOrderId);
}

export async function lockOrderPalletAllocation(
    transaction: Prisma.TransactionClient,
    order: { sourceWarehouseOrderId: number | null; departmentId: number },
): Promise<void> {
    // Negative keys reserve a separate range for department pallets without a warehouse order.
    await lockAllocation(transaction, order.sourceWarehouseOrderId ?? -order.departmentId);
}
