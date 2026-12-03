import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { appLogger } from '../../config/logger/appLogger.js';
import { prisma } from '../../config/prisma.js';
import { dataDumpConfig } from './dataDump.config.js';

type SheetRow = Record<string, string | number | boolean | null>;

function millisecondsUntilNextRun(hour: number): number {
    const nextRun = new Date();
    nextRun.setHours(hour, 0, 0, 0);
    if (nextRun <= new Date()) nextRun.setDate(nextRun.getDate() + 1);
    return nextRun.getTime() - Date.now();
}

function formatDate(value: Date | null): string | null {
    return value?.toISOString() ?? null;
}

function formatDumpTimestamp(value: Date): string {
    return value.toISOString().replaceAll(':', '-').replace('.', '-');
}

function appendSheet(workbook: XLSX.WorkBook, name: string, rows: SheetRow[]): void {
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet['!cols'] = Object.keys(rows[0] ?? {}).map((key) => ({
        wch: Math.min(Math.max(key.length + 2, 14), 40),
    }));
    XLSX.utils.book_append_sheet(workbook, sheet, name);
}

async function writeDataDump(): Promise<string> {
    const [shortages, warehouseOrders] = await Promise.all([
        prisma.brakiShortage.findMany({
            where: { isArchived: false },
            select: {
                id: true,
                productName: true,
                skuCode: true,
                dimension: true,
                quantity: true,
                reason: true,
                timestamp: true,
                cutAt: true,
                finishedAt: true,
                updatedAt: true,
                department: { select: { name: true, slug: true } },
                product: { select: { skuCode: true, model: true, manualDimensions: true } },
                workflowStatus: { select: { code: true, label: true } },
            },
            orderBy: [{ department: { name: 'asc' } }, { updatedAt: 'desc' }, { id: 'desc' }],
        }),
        prisma.warehouseOrder.findMany({
            where: { archivedAt: null },
            select: {
                id: true,
                orderNumber: true,
                contractor: { select: { name: true } },
                orderType: true,
                dateTo: true,
                createdAt: true,
                updatedAt: true,
                workflowStatus: { select: { code: true, label: true } },
                items: {
                    select: {
                        id: true,
                        quantity: true,
                        errorReason: true,
                        workflowStatus: { select: { code: true, label: true } },
                        product: {
                            select: {
                                skuCode: true,
                                model: true,
                                manualDimensions: true,
                                department: { select: { name: true, slug: true } },
                            },
                        },
                        pallet: { select: { name: true } },
                        departmentOrderItems: {
                            select: {
                                order: { select: { name: true, department: { select: { name: true, slug: true } } } },
                                pallet: { select: { name: true } },
                            },
                        },
                    },
                    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
                },
                pallets: {
                    select: {
                        name: true,
                        ready: true,
                        finishedAt: true,
                        workflowStatus: { select: { code: true, label: true } },
                        ownerDepartment: { select: { name: true, slug: true } },
                        assignments: {
                            select: { order: { select: { name: true, department: { select: { name: true, slug: true } } } } },
                        },
                    },
                    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
                },
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        }),
    ]);

    const shortageRows: SheetRow[] = shortages.map((shortage) => ({
        'ID braku': shortage.id,
        Dział: shortage.department.name,
        'Kod działu': shortage.department.slug,
        SKU: shortage.product?.skuCode ?? shortage.skuCode,
        Produkt: shortage.product?.model ?? shortage.productName,
        Wymiary: shortage.product?.manualDimensions ?? shortage.dimension,
        'Ilość sztuk': shortage.quantity,
        Status: shortage.workflowStatus.label,
        'Kod statusu': shortage.workflowStatus.code,
        Powód: shortage.reason,
        'Data zgłoszenia': shortage.timestamp,
        'Data cięcia': formatDate(shortage.cutAt),
        'Data zakończenia': formatDate(shortage.finishedAt),
        'Ostatnia zmiana': formatDate(shortage.updatedAt),
    }));

    const warehouseItemRows: SheetRow[] = warehouseOrders.flatMap((order) => order.items.map((item) => ({
        'Numer zamówienia': order.orderNumber,
        'ID zamówienia': order.id,
        Firma: order.contractor?.name ?? null,
        Typ: order.orderType,
        'Status zamówienia': order.workflowStatus.label,
        'Termin realizacji': formatDate(order.dateTo),
        Dział: item.product.department.name,
        'Kod działu': item.product.department.slug,
        SKU: item.product.skuCode,
        Produkt: item.product.model,
        Wymiary: item.product.manualDimensions,
        'Ilość sztuk': item.quantity,
        'Status pozycji': item.workflowStatus.label,
        'Paleta magazynowa': item.pallet?.name ?? null,
        'Działy zleceń': item.departmentOrderItems.map(({ order: departmentOrder }) => departmentOrder.department.name).join(', ') || null,
        'Zlecenia działowe': item.departmentOrderItems.map(({ order: departmentOrder }) => departmentOrder.name ?? '').filter(Boolean).join(', ') || null,
        'Palety działowe': item.departmentOrderItems.map(({ pallet }) => pallet?.name ?? '').filter(Boolean).join(', ') || null,
        'Błąd pozycji': item.errorReason,
    })));

    const palletRows: SheetRow[] = warehouseOrders.flatMap((order) => order.pallets.map((pallet) => ({
        'Numer zamówienia': order.orderNumber,
        'ID zamówienia': order.id,
        Paleta: pallet.name,
        'Dział właściciela': pallet.ownerDepartment?.name ?? null,
        'Kod działu właściciela': pallet.ownerDepartment?.slug ?? null,
        Status: pallet.workflowStatus.label,
        'Kod statusu': pallet.workflowStatus.code,
        Gotowa: pallet.ready ? 'tak' : 'nie',
        'Data zakończenia': formatDate(pallet.finishedAt),
        'Działy zleceń': pallet.assignments.map(({ order: departmentOrder }) => departmentOrder.department.name).join(', ') || null,
        'Zlecenia działowe': pallet.assignments.map(({ order: departmentOrder }) => departmentOrder.name ?? '').filter(Boolean).join(', ') || null,
    })));

    const now = new Date();
    const workbook = XLSX.utils.book_new();
    appendSheet(workbook, 'Podsumowanie', [
        { Pole: 'Data utworzenia', Wartość: now.toISOString() },
        { Pole: 'Aktywne braki', Wartość: shortages.length },
        { Pole: 'Aktywne zamówienia magazynowe', Wartość: warehouseOrders.length },
        { Pole: 'Pozycje zamówień magazynowych', Wartość: warehouseItemRows.length },
        { Pole: 'Palety', Wartość: palletRows.length },
    ]);
    appendSheet(workbook, 'Aktywne braki', shortageRows);
    appendSheet(workbook, 'Pozycje magazynowe', warehouseItemRows);
    appendSheet(workbook, 'Palety', palletRows);

    const directory = path.resolve(process.cwd(), dataDumpConfig.directory);
    const fileName = `backup-${formatDumpTimestamp(now)}.xlsx`;
    const filePath = path.join(directory, fileName);
    const temporaryPath = `${filePath}.tmp`;
    const contents = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' });

    await mkdir(directory, { recursive: true });
    await writeFile(temporaryPath, contents);
    await rename(temporaryPath, filePath);

    return filePath;
}

let timer: NodeJS.Timeout | null = null;
let isRunning = false;

async function runSafely(): Promise<void> {
    if (isRunning) {
        appLogger.warn('[data-dump] Previous run is still in progress.');
        return;
    }

    isRunning = true;
    try {
        const filePath = await writeDataDump();
        appLogger.info(`[data-dump] Created backup: ${filePath}`);
    } catch (error) {
        appLogger.error(`[data-dump] Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
        isRunning = false;
    }
}

function schedule(): void {
    const delay = millisecondsUntilNextRun(dataDumpConfig.hour);
    timer = setTimeout(async () => {
        await runSafely();
        schedule();
    }, delay);
    timer.unref();
    appLogger.info(`[data-dump] Next run scheduled in ${Math.round(delay / 60000)} minutes.`);
}

export function startDataDumpCron(): void {
    if (!dataDumpConfig.enabled) {
        appLogger.info('[data-dump] Cron is disabled.');
        return;
    }

    if (dataDumpConfig.runOnStartup) void runSafely();
    schedule();
}

export function stopDataDumpCron(): void {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
}
