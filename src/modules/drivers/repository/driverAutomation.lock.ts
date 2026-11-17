import type { Prisma } from '@prisma/client';

const driverAutomationLockNamespace = 4218;

export async function lockDepartmentDriverAutomation(
    transaction: Prisma.TransactionClient,
    departmentId: number,
): Promise<void> {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${driverAutomationLockNamespace}, ${departmentId})`;
}
