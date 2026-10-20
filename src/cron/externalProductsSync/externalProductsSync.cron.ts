import mysql, { type ConnectionOptions, type RowDataPacket } from 'mysql2/promise';
import { appLogger } from '../../config/logger/appLogger.js';
import { prisma } from '../../config/prisma.js';
import {
    externalProductsCatalogMySqlConfig,
    externalProductsSyncConfig,
} from './externalProductsSync.config.js';

const WEIGHT_PARAM_ID = 2;
const PRODUCT_IMAGE_BASE_URL = 'https://www.bolma.pl/img/';
const PRODUCT_THUMBNAIL_BASE_URL = 'https://www.bolma.pl/img/thumbs/w249h233q100/';

type ExternalProductRow = RowDataPacket & {
    id: number;
    tytul: string | null;
    tytul2: string | null;
    opis: string | null;
    nr_kat: string | null;
    pozycja_magazynowa: string | null;
    department_sign: string | null;
    photo_dir: string | null;
    photo_file: string | null;
    photo_file_type: string | null;
    weight_value: string | number | null;
};

type ExistingProduct = {
    id: number;
    skuCode: string;
    thumbnailPath: string | null;
    imagePath: string | null;
    warehousePosition: string | null;
    weightKg: number | null;
};

type SyncStats = {
    fetched: number;
    created: number;
    matchedExistingSku: number;
    skippedNoDepartment: number;
    skippedNoSku: number;
    skippedDuplicateExternal: number;
    updatedPhotos: number;
    updatedWarehousePositions: number;
    updatedWeights: number;
};

function normalizeString(value: unknown): string | null {
    if (value === null || value === undefined) return null;

    const normalized = String(value).trim();
    return normalized || null;
}

function normalizeDepartmentCode(value: unknown): string | null {
    return normalizeString(value)?.toUpperCase() ?? null;
}

function normalizeNumber(value: unknown): number | null {
    const normalized = normalizeString(value);
    if (!normalized) return null;

    const numberValue = Number(normalized.replace(',', '.'));
    return Number.isFinite(numberValue) ? numberValue : null;
}

function normalizeInteger(value: unknown, fallback: number): number {
    const numberValue = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(numberValue) ? numberValue : fallback;
}

function parseBoolean(value: unknown, fallback = false): boolean {
    const normalized = normalizeString(value)?.toLowerCase();
    if (!normalized) return fallback;
    if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
    return fallback;
}

function getMySqlConfig(): ConnectionOptions | null {
    if (externalProductsCatalogMySqlConfig.url) {
        const url = new URL(externalProductsCatalogMySqlConfig.url);

        return {
            host: url.hostname,
            port: normalizeInteger(url.port, 3306),
            database: url.pathname.replace(/^\/+/, ''),
            user: decodeURIComponent(url.username),
            password: decodeURIComponent(url.password),
            charset: externalProductsCatalogMySqlConfig.charset ?? 'utf8',
            connectTimeout: normalizeInteger(
                externalProductsCatalogMySqlConfig.connectTimeoutMs,
                10000,
            ),
            ssl: parseBoolean(externalProductsCatalogMySqlConfig.ssl) ? {} : undefined,
        };
    }

    if (
        !externalProductsCatalogMySqlConfig.host ||
        !externalProductsCatalogMySqlConfig.database ||
        !externalProductsCatalogMySqlConfig.username
    ) {
        return null;
    }

    return {
        host: externalProductsCatalogMySqlConfig.host,
        port: normalizeInteger(externalProductsCatalogMySqlConfig.port, 3306),
        database: externalProductsCatalogMySqlConfig.database,
        user: externalProductsCatalogMySqlConfig.username,
        password: externalProductsCatalogMySqlConfig.password ?? '',
        charset: externalProductsCatalogMySqlConfig.charset ?? 'utf8',
        connectTimeout: normalizeInteger(
            externalProductsCatalogMySqlConfig.connectTimeoutMs,
            10000,
        ),
        ssl: parseBoolean(externalProductsCatalogMySqlConfig.ssl) ? {} : undefined,
    };
}

function buildProductName(row: ExternalProductRow): string {
    const name = [row.tytul, row.tytul2, row.opis]
        .map((value) => normalizeString(value)?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim())
        .filter((value): value is string => Boolean(value))
        .join(' ');

    return name || normalizeString(row.nr_kat) || `Produkt ${row.id}`;
}

function buildPhotoUrl(row: ExternalProductRow, baseUrl: string): string | null {
    const directory = normalizeString(row.photo_dir);
    const file = normalizeString(row.photo_file);
    if (!directory || !file) return null;

    const fileType = normalizeString(row.photo_file_type);
    const filename = file.includes('.') || !fileType ? file : `${file}.${fileType.replace(/^\.+/, '')}`;
    const path = [directory, filename]
        .flatMap((value) => value.split('/'))
        .filter(Boolean)
        .map(encodeURIComponent)
        .join('/');

    return `${baseUrl}${path}`;
}

function isExternalPhoto(path: string | null): boolean {
    return !path || path.startsWith(PRODUCT_IMAGE_BASE_URL) || path.startsWith(PRODUCT_THUMBNAIL_BASE_URL);
}

async function fetchExternalProducts(mysqlConfig: ConnectionOptions): Promise<ExternalProductRow[]> {
    const connection = await mysql.createConnection(mysqlConfig);

    try {
        const [rows] = await connection.execute<ExternalProductRow[]>(
            `SELECT
                p.id,
                p.tytul,
                p.tytul2,
                p.opis,
                p.nr_kat,
                p.pozycja_magazynowa,
                p.department_sign,
                photo.dir AS photo_dir,
                photo.file AS photo_file,
                photo.file_type AS photo_file_type,
                weight_param.value AS weight_value
            FROM products p
            LEFT JOIN products_2_params weight_param
                ON weight_param.product_id = p.id
                AND weight_param.param_id = ?
            LEFT JOIN photos photo
                ON photo.id = (
                    SELECT photo_inner.id
                    FROM photos photo_inner
                    WHERE photo_inner.type_id = p.id
                    ORDER BY photo_inner.sort ASC, photo_inner.id ASC
                    LIMIT 1
                )
            WHERE p.status = 1
                AND p.nr_kat IS NOT NULL
                AND TRIM(p.nr_kat) <> ''
            ORDER BY p.id ASC`,
            [WEIGHT_PARAM_ID],
        );

        return rows;
    } finally {
        await connection.end();
    }
}

async function syncExternalProducts(mysqlConfig: ConnectionOptions): Promise<SyncStats> {
    const stats: SyncStats = {
        fetched: 0,
        created: 0,
        matchedExistingSku: 0,
        skippedNoDepartment: 0,
        skippedNoSku: 0,
        skippedDuplicateExternal: 0,
        updatedPhotos: 0,
        updatedWarehousePositions: 0,
        updatedWeights: 0,
    };
    const [externalProducts, departments, existingProducts] = await Promise.all([
        fetchExternalProducts(mysqlConfig),
        prisma.department.findMany({ select: { id: true, shortcut: true } }),
        prisma.product.findMany({
            select: {
                id: true,
                skuCode: true,
                thumbnailPath: true,
                imagePath: true,
                warehousePosition: true,
                weightKg: true,
            },
        }),
    ]);

    stats.fetched = externalProducts.length;
    const departmentsByShortcut = new Map<string, number>();
    for (const department of departments) {
        const shortcut = normalizeDepartmentCode(department.shortcut);
        if (shortcut) departmentsByShortcut.set(shortcut, department.id);
    }
    const existingBySku = new Map(existingProducts.map((product) => [product.skuCode, product]));
    const seenSkus = new Set<string>();
    const productsToCreate: Array<{
        departmentId: number;
        skuCode: string;
        model: string;
        warehousePosition: string | null;
        thumbnailPath: string | null;
        imagePath: string | null;
        weightKg: number | null;
    }> = [];
    const productUpdates: Array<{ id: number; data: Partial<ExistingProduct> }> = [];

    for (const row of externalProducts) {
        const skuCode = normalizeString(row.nr_kat);
        if (!skuCode) {
            stats.skippedNoSku += 1;
            continue;
        }

        const departmentId = departmentsByShortcut.get(normalizeDepartmentCode(row.department_sign) ?? '');
        if (!departmentId) {
            stats.skippedNoDepartment += 1;
            continue;
        }

        if (seenSkus.has(skuCode)) {
            stats.skippedDuplicateExternal += 1;
            continue;
        }
        seenSkus.add(skuCode);

        const imagePath = buildPhotoUrl(row, PRODUCT_IMAGE_BASE_URL);
        const thumbnailPath = buildPhotoUrl(row, PRODUCT_THUMBNAIL_BASE_URL);
        const warehousePosition = normalizeString(row.pozycja_magazynowa);
        const weightKg = normalizeNumber(row.weight_value);
        const existingProduct = existingBySku.get(skuCode);

        if (!existingProduct) {
            productsToCreate.push({
                departmentId,
                skuCode,
                model: buildProductName(row),
                warehousePosition,
                thumbnailPath,
                imagePath,
                weightKg,
            });
            continue;
        }

        stats.matchedExistingSku += 1;
        const data: Partial<ExistingProduct> = {};
        if (thumbnailPath && thumbnailPath !== existingProduct.thumbnailPath && isExternalPhoto(existingProduct.thumbnailPath)) {
            data.thumbnailPath = thumbnailPath;
        }
        if (imagePath && imagePath !== existingProduct.imagePath && isExternalPhoto(existingProduct.imagePath)) {
            data.imagePath = imagePath;
        }
        if (warehousePosition !== existingProduct.warehousePosition) data.warehousePosition = warehousePosition;
        if (weightKg !== null && weightKg !== existingProduct.weightKg) data.weightKg = weightKg;

        if (Object.keys(data).length > 0) productUpdates.push({ id: existingProduct.id, data });
    }

    if (productsToCreate.length > 0) {
        const result = await prisma.product.createMany({ data: productsToCreate, skipDuplicates: true });
        stats.created = result.count;
    }
    if (productUpdates.length > 0) {
        await prisma.$transaction(productUpdates.map((product) => prisma.product.update({
            where: { id: product.id },
            data: product.data,
        })));
        stats.updatedPhotos = productUpdates.filter((product) => product.data.imagePath || product.data.thumbnailPath).length;
        stats.updatedWarehousePositions = productUpdates.filter((product) => product.data.warehousePosition !== undefined).length;
        stats.updatedWeights = productUpdates.filter((product) => product.data.weightKg !== undefined).length;
    }

    return stats;
}

let timer: NodeJS.Timeout | null = null;
let isRunning = false;

function millisecondsUntilNextRun(hour: number): number {
    const nextRun = new Date();
    nextRun.setHours(hour, 0, 0, 0);
    if (nextRun <= new Date()) nextRun.setDate(nextRun.getDate() + 1);
    return nextRun.getTime() - Date.now();
}

async function runExternalProductsSync(): Promise<void> {
    const mysqlConfig = getMySqlConfig();
    if (!mysqlConfig) {
        appLogger.warn('[external-products-sync] MySQL configuration is missing.');
        return;
    }
    if (isRunning) {
        appLogger.warn('[external-products-sync] Previous synchronization is still running.');
        return;
    }

    isRunning = true;
    try {
        const stats = await syncExternalProducts(mysqlConfig);
        appLogger.info(`[external-products-sync] Done. ${JSON.stringify(stats)}`);
    } catch (error) {
        appLogger.error(`[external-products-sync] Synchronization failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
        isRunning = false;
    }
}

function scheduleExternalProductsSync(hour: number): void {
    const delay = millisecondsUntilNextRun(hour);
    timer = setTimeout(async () => {
        await runExternalProductsSync();
        scheduleExternalProductsSync(hour);
    }, delay);
    timer.unref();
    appLogger.info(`[external-products-sync] Next synchronization scheduled in ${Math.round(delay / 60000)} minutes.`);
}

export function startExternalProductsSyncCron(): void {
    const mysqlConfig = getMySqlConfig();
    if (!externalProductsSyncConfig.enabled) {
        appLogger.info('[external-products-sync] Synchronization is disabled.');
        return;
    }
    if (!mysqlConfig) {
        appLogger.warn('[external-products-sync] Synchronization is enabled, but MySQL configuration is missing.');
        return;
    }

    if (externalProductsSyncConfig.runOnStartup) void runExternalProductsSync();
    scheduleExternalProductsSync(externalProductsSyncConfig.hour);
}

export function stopExternalProductsSyncCron(): void {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
}
