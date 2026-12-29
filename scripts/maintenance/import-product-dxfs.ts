import 'dotenv/config';
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '@prisma/client';
import fg from 'fast-glob';
import { sanitizeSegment } from '../../src/modules/products/uploads/productPath.js';

function pathKey(value: string): string {
    return process.platform === 'win32' ? value.toLowerCase() : value;
}

async function main(): Promise<void> {
    const { values } = parseArgs({
        options: { apply: { type: 'boolean' }, 'dry-run': { type: 'boolean' } },
    });
    if (values.apply && values['dry-run']) {
        throw new Error('Wybierz jeden tryb: --dry-run lub --apply.');
    }

    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('Brak DATABASE_URL.');

    const productsRoot = await realpath(path.resolve(process.env.UPLOADS_ROOT_PATH || 'public/uploads', 'products'));
    const files = await fg('*/dxfs/*.[dD][xX][fF]', {
        cwd: productsRoot,
        onlyFiles: true,
        followSymbolicLinks: false,
        ignore: ['_staging/**'],
    });
    files.sort();
    console.log(`Tryb: ${values.apply ? 'apply' : 'dry-run'}. Znaleziono DXF: ${files.length} w ${productsRoot}`);
    if (!files.length) return;

    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    try {
        // filePath nie ma ograniczenia UNIQUE. Równoległe importy nie mogą dodać tej samej ścieżki.
        await prisma.$transaction(async (tx) => {
            const products = await tx.product.findMany({ select: { id: true, skuCode: true } });
            const registered = await tx.productDxfFile.findMany({ select: { productId: true, filePath: true } });
            const byFolder = Map.groupBy(products, (product) => pathKey(sanitizeSegment(product.skuCode)));
            const byPath = Map.groupBy(registered, (file) => pathKey(file.filePath));
            const pending: Prisma.ProductDxfFileCreateManyInput[] = [];
            let existing = 0;
            let skipped = 0;

            for (const relativePath of files) {
                const folder = path.posix.dirname(path.posix.dirname(relativePath));
                const filePath = `/uploads/products/${relativePath}`;
                const matches = byFolder.get(pathKey(folder));
                const product = matches?.[0];
                if (!product || matches.length !== 1) {
                    console.warn(`[pominięto] ${filePath} — ${matches?.map((item) => item.skuCode).join(', ') || 'brak produktu'}`);
                    skipped++;
                    continue;
                }

                const records = byPath.get(pathKey(filePath));
                if (records) {
                    if (records.length === 1 && records[0]?.productId === product.id) {
                        existing++;
                    } else {
                        console.warn(`[pominięto] ${filePath} — konflikt istniejących przypisań`);
                        skipped++;
                    }
                    continue;
                }

                pending.push({ productId: product.id, filePath, originalName: path.posix.basename(relativePath) });
                console.log(`[do dodania] ${product.skuCode} (ID ${product.id}) — ${filePath}`);
            }

            console.log(`Już w bazie: ${existing}. Pominięto: ${skipped}. Do dodania: ${pending.length}.`);
            if (values.apply && pending.length) {
                await tx.productDxfFile.createMany({ data: pending });
            }
        }, { isolationLevel: 'Serializable' });
        if (values.apply) console.log('Import zakończony.');
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
