import 'dotenv/config';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const apply = process.argv.includes('--apply');
const root = path.resolve(process.cwd(), process.env.UPLOADS_ROOT_PATH || 'public/uploads');
const productsRoot = path.join(root, 'products');
const publicRoot = '/uploads';
const url = process.env.DATABASE_URL;
if (!url) throw new Error('Missing DATABASE_URL environment variable.');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

type Operation = { source: string; target: string; label: string; update: () => Promise<unknown> };

async function main(): Promise<void> {
    const products = await prisma.product.findMany({ select: {
        id: true, skuCode: true, imagePath: true, thumbnailPath: true,
        dxfFiles: { select: { id: true, filePath: true } },
        manufacturingFiles: { select: { id: true, filePath: true } },
        productionElements: { select: { id: true, name: true, dxfFilePath: true } },
    } });
    const operations: Operation[] = [];
    for (const product of products) {
        const sku = segment(product.skuCode);
        const add = (sourcePublic: string | null, folder: string, name: string, label: string, update: (targetPublic: string) => Promise<unknown>) => {
            const source = existingFile(sourcePublic);
            if (!source) return;
            const target = path.join(productsRoot, sku, folder, name);
            if (source === target) return;
            operations.push({ source, target, label, update: () => update(publicPath(target)) });
        };
        const imageFilePath = existingFile(product.imagePath);
        const thumbnailFilePath = existingFile(product.thumbnailPath);
        const photoPublicPath = imageFilePath ? product.imagePath : thumbnailFilePath ? product.thumbnailPath : null;
        const photoFilePath = imageFilePath || thumbnailFilePath;
        if (photoPublicPath && photoFilePath) add(photoPublicPath, 'photos', path.basename(photoFilePath), `${product.skuCode}: zdjęcie`, async (target) => prisma.product.update({ where: { id: product.id }, data: { imagePath: product.imagePath === photoPublicPath ? target : product.imagePath, thumbnailPath: product.thumbnailPath === photoPublicPath ? target : product.thumbnailPath } }));
        product.dxfFiles.forEach((file) => add(file.filePath, 'dxfs', path.basename(file.filePath), `${product.skuCode}: DXF`, (target) => prisma.productDxfFile.update({ where: { id: file.id }, data: { filePath: target } })));
        product.manufacturingFiles.forEach((file) => add(file.filePath, 'manufacturing-instructions', path.basename(file.filePath), `${product.skuCode}: plik wytwarzania`, (target) => prisma.productManufacturingFile.update({ where: { id: file.id }, data: { filePath: target } })));
        product.productionElements.forEach((element) => add(element.dxfFilePath, 'production-elements', `${sku}_${segment(element.name)}.dxf`, `${product.skuCode}: ${element.name}`, (target) => prisma.productProductionElement.update({ where: { id: element.id }, data: { dxfFilePath: target } })));
    }
    ensureUniqueTargets(operations);
    operations.forEach((item) => console.log(`[move] ${item.label}: ${publicPath(item.source)} -> ${publicPath(item.target)}`));
    console.log(`\nMode: ${apply ? 'apply' : 'dry-run'}`);
    console.log(`Files to move: ${operations.length}`);
    if (!apply) return;
    const moved: Operation[] = [];
    try {
        for (const item of operations) { await fs.mkdir(path.dirname(item.target), { recursive: true }); await fs.rename(item.source, item.target); moved.push(item); }
        for (const item of operations) await item.update();
    } catch (error) {
        await Promise.all(moved.reverse().map((item) => fs.rename(item.target, item.source).catch(() => undefined)));
        throw error;
    }
}

function existingFile(value: string | null): string | null {
    if (!value?.startsWith(`${publicRoot}/`)) return null;
    const file = path.resolve(root, value.slice(publicRoot.length + 1));
    const relative = path.relative(root, file);
    return relative.startsWith('..') || path.isAbsolute(relative) || !fsSync.existsSync(file) || !fsSync.statSync(file).isFile() ? null : file;
}
function publicPath(file: string): string { return `${publicRoot}/${path.relative(root, file).replaceAll(path.sep, '/')}`; }
function segment(value: string): string { return value.trim().replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_').replace(/^\.+/, '').slice(0, 120) || 'unknown'; }
function ensureUniqueTargets(operations: Operation[]): void { const seen = new Set<string>(); for (const item of operations) { if (seen.has(item.target)) throw new Error(`Target collision: ${item.target}`); seen.add(item.target); } }

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
