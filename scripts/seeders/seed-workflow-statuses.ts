import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { workflowStatusSeeds } from './workflowStatuses.seed.config';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('Brakuje zmiennej środowiskowej DATABASE_URL.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function main(): Promise<void> {
    for (const seed of workflowStatusSeeds) {
        const [status, ...duplicates] = await prisma.workflowStatus.findMany({
            where: { scope: seed.scope, code: seed.code, departmentId: null },
            orderBy: { id: 'asc' },
        });

        if (status) {
            await prisma.workflowStatus.update({ where: { id: status.id }, data: seed });
        } else {
            await prisma.workflowStatus.create({ data: { ...seed, departmentId: null } });
        }

        if (duplicates.length) {
            await prisma.workflowStatus.updateMany({
                where: { id: { in: duplicates.map((duplicate) => duplicate.id) } },
                data: { active: false },
            });
        }
    }

    console.log(`Zsynchronizowano ${workflowStatusSeeds.length} statusów workflow.`);
}

main()
    .catch((error: unknown) => {
        console.error(`\nBłąd: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
