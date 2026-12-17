import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { OptimaBridgePwpState, PrismaClient } from '@prisma/client';

async function main(): Promise<void> {
    const { values, positionals } = parseArgs({
        options: { apply: { type: 'boolean' }, 'dry-run': { type: 'boolean' } },
        allowPositionals: true,
    });
    const [filePath] = positionals;
    if (!filePath || positionals.length !== 1 || (values.apply && values['dry-run'])) {
        throw new Error('Użycie: npm run maintenance:complete-pwp-by-sku -- <plik SKU> [--dry-run | --apply]');
    }

    const file = await readFile(filePath, 'utf8');
    const skuCodes = [...new Set(file.split(/\r?\n/).map((skuCode) => skuCode.trim()).filter(Boolean))];
    if (skuCodes.length === 0) throw new Error('Plik nie zawiera żadnych SKU.');

    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('Brakuje zmiennej środowiskowej DATABASE_URL.');

    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    const failed = OptimaBridgePwpState.Failed;
    const matchingItems = { skuCode: { in: skuCodes } };
    const matchingPwp = { items: { some: matchingItems } };

    try {
        if (values.apply) {
            const { count } = await prisma.optimaBridgePwp.updateMany({
                where: { ...matchingPwp, state: failed },
                data: { state: OptimaBridgePwpState.Completed, finishedAt: new Date() },
            });
            console.log(`Ustawiono status „Zakończono” dla ${count} PWP.`);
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
