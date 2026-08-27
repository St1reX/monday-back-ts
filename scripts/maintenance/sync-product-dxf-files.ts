import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

type DxfStorageFile = {
    filename: string;
    filePath: string;
};

const shouldApply = process.argv.includes('--apply');
const uploadsRootPath = path.resolve(process.cwd(), process.env.UPLOADS_ROOT_PATH || 'public/uploads');
const productDxfDirectory = path.join(uploadsRootPath, 'products', 'dxf');
const productDxfPublicPath = '/uploads/products/dxf';
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('Missing DATABASE_URL environment variable.');
}

const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

async function main(): Promise<void> {
    const [products, storageFilesBySku] = await Promise.all([
        prisma.product.findMany({
            select: {
                id: true,
                skuCode: true,
                dxfFiles: {
                    select: {
                        id: true,
                        filePath: true,
                        originalName: true,
                    },
                },
            },
            orderBy: [{ skuCode: 'asc' }, { id: 'asc' }],
        }),
        findStorageDxfFiles(),
    ]);

    let createdCount = 0;
    let updatedCount = 0;
    let matchedProductsCount = 0;

    for (const product of products) {
        const skuCode = normalizeDxfSku(product.skuCode);
        const storageFiles = storageFilesBySku.get(skuCode) || [];

        if (!storageFiles.length) {
            continue;
        }

        matchedProductsCount += 1;

        for (const storageFile of storageFiles) {
            const existingFile = product.dxfFiles.find((file) => (
                getFilename(file.filePath) === storageFile.filename ||
                file.originalName === storageFile.filename
            ));

            if (!existingFile) {
                createdCount += 1;
                console.log(`[create] ${product.skuCode} -> ${storageFile.filePath}`);

                if (shouldApply) {
                    await prisma.productDxfFile.create({
                        data: {
                            productId: product.id,
                            filePath: storageFile.filePath,
                            originalName: storageFile.filename,
                        },
                    });
                }

                continue;
            }

            if (
                existingFile.filePath !== storageFile.filePath ||
                existingFile.originalName !== storageFile.filename
            ) {
                updatedCount += 1;
                console.log(`[update] ${product.skuCode} #${existingFile.id} -> ${storageFile.filePath}`);

                if (shouldApply) {
                    await prisma.productDxfFile.update({
                        where: { id: existingFile.id },
                        data: {
                            filePath: storageFile.filePath,
                            originalName: storageFile.filename,
                        },
                    });
                }
            }
        }
    }

    console.log('');
    console.log(`Mode: ${shouldApply ? 'apply' : 'dry-run'}`);
    console.log(`Storage DXF files: ${countStorageFiles(storageFilesBySku)}`);
    console.log(`Matched products: ${matchedProductsCount}`);
    console.log(`Records to create: ${createdCount}`);
    console.log(`Records to update: ${updatedCount}`);
}

async function findStorageDxfFiles(): Promise<Map<string, DxfStorageFile[]>> {
    const result = new Map<string, DxfStorageFile[]>();
    const entries = await fs.readdir(productDxfDirectory, { withFileTypes: true }).catch(() => []);

    entries.forEach((entry) => {
        if (!entry.isFile() || path.extname(entry.name).toLowerCase() !== '.dxf') {
            return;
        }

        const skuCode = getSkuCodeFromDxfFilename(entry.name);
        if (!skuCode) {
            return;
        }

        const files = result.get(skuCode) || [];

        files.push({
            filename: entry.name,
            filePath: `${productDxfPublicPath}/${entry.name}`,
        });
        result.set(skuCode, files);
    });

    result.forEach((files) => {
        files.sort((first, second) => first.filename.localeCompare(second.filename, 'pl'));
    });

    return result;
}

function normalizeDxfSku(value: string | null | undefined): string {
    return String(value || '')
        .trim()
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^\.+/, '')
        .slice(0, 120);
}

function getSkuCodeFromDxfFilename(filename: string): string {
    return normalizeDxfSku(
        path.basename(filename, path.extname(filename)).replace(/\(\d+\)$/, ''),
    );
}

function getFilename(filePath: string): string {
    return filePath.split('/').pop() || filePath;
}

function countStorageFiles(storageFilesBySku: Map<string, DxfStorageFile[]>): number {
    return [...storageFilesBySku.values()].reduce((total, files) => total + files.length, 0);
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
