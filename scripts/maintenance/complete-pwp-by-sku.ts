import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { OptimaBridgePwpState, PrismaClient } from '@prisma/client';

async function main(): Promise<void> {
    const { values, positionals } = parseArgs({
        options: { all: { type: 'boolean' }, apply: { type: 'boolean' }, 'dry-run': { type: 'boolean' } },
        allowPositionals: true,
    });
    const [filePath] = positionals;
    const validScope = values.all ? positionals.length === 0 : positionals.length === 1 && !!filePath;
    if (!validScope || (values.apply && values['dry-run'])) {
        throw new Error('Użycie: npm run maintenance:complete-pwp-by-sku -- (--all | <plik SKU>) [--dry-run | --apply]');
    }

    const file = filePath ? await readFile(filePath, 'utf8') : '';
    const skuCodes = [...new Set(file.split(/\r?\n/).map((skuCode) => skuCode.trim()).filter(Boolean))];
    if (filePath && skuCodes.length === 0) throw new Error('Plik nie zawiera żadnych SKU.');

    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('Brakuje zmiennej środowiskowej DATABASE_URL.');

    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    const completed = OptimaBridgePwpState.Completed;
    const failed = OptimaBridgePwpState.Failed;
    const matchingItems = { skuCode: { in: skuCodes } };
    const historicalPwp = { warehouseCode: null };
    const matchingPwp = { ...historicalPwp, items: { some: matchingItems } };
    const pwpToComplete = values.all ? { ...historicalPwp, state: { not: completed } } : { ...matchingPwp, state: failed };

    try {
        if (values.apply) {
            const { count } = await prisma.optimaBridgePwp.updateMany({
                where: pwpToComplete,
                data: { state: completed, finishedAt: new Date(), nextAttemptAt: null, leaseToken: null },
            });
            console.log(`Ustawiono status „Zakończono” dla ${count} PWP.`);
            return;
        }

        if (values.all) {
            const countsByState = await prisma.optimaBridgePwp.groupBy({
                by: ['state'],
                where: pwpToComplete,
                _count: { _all: true },
                orderBy: { state: 'asc' },
            });
            console.log('Podgląd (dry run) dla historycznych PWP');
            console.log('Status\tPWP do zamknięcia');
            for (const { state, _count } of countsByState) {
                console.log(`${state}\t${_count._all}`);
            }
            const totalToComplete = countsByState.reduce((total, { _count }) => total + _count._all, 0);
            console.log(`PWP do zamknięcia: ${totalToComplete}.`);
            return;
        }

        const pwps = await prisma.optimaBridgePwp.findMany({
            where: matchingPwp,
            select: { state: true, items: { where: matchingItems, select: { skuCode: true } } },
        });
        const counts = new Map(skuCodes.map((skuCode) => [skuCode, { total: 0, toComplete: 0 }]));
        let totalToComplete = 0;

        for (const pwp of pwps) {
            const toComplete = pwp.state === failed;
            if (toComplete) totalToComplete++;

            for (const skuCode of new Set(pwp.items.map((item) => item.skuCode))) {
                const count = counts.get(skuCode)!;
                count.total++;
                if (toComplete) count.toComplete++;
            }
        }

        console.log('Podgląd (dry run)');
        console.log('SKU\tPWP ogółem\tPWP do zamknięcia');
        for (const [skuCode, { total, toComplete }] of counts) {
            console.log(`${skuCode}\t${total}\t${toComplete}`);
        }
        console.log(`Unikalne PWP: ${pwps.length}, do zamknięcia: ${totalToComplete}.`);
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
