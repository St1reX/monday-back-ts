import type { Prisma } from '@prisma/client';

export async function lockDriverTransport(
    transaction: Prisma.TransactionClient,
    transportId: number,
): Promise<void> {
    await transaction.$queryRaw`SELECT id FROM driver_transports WHERE id = ${transportId} FOR UPDATE`;
}
