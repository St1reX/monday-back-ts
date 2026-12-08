import fs from 'node:fs/promises';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { getUploadDirectory } from '../../../config/multer.js';
import moment from '../../../shared/utils/date/formatDate.js';
import { warehouseOrderTypes } from '../constants/warehouse.const.js';
import type {
    WarehouseOrderWithDetails,
    WarehouseOrdersRepository,
} from '../repository/warehouseOrders.repository.js';
import type { WarehouseOrderImportRequest } from '../types/requests/warehouseOrders.request.types.js';
import type {
    WarehouseImportedItem,
    WarehouseOrderImportIssue,
    WarehouseOrderImportValidation,
    WarehouseOrderImportValidationResponse,
} from '../types/warehouseOrderImport.types.js';

export class WarehouseOrderImportService {
    constructor(private readonly repository: WarehouseOrdersRepository) {}

    /** Sprawdza plik, mapowanie i dane katalogowe, zwracając błędy oraz listę nowych produktów bez zapisu importu. */
    async validate(
        input: WarehouseOrderImportRequest,
        filePath: string,
    ): Promise<WarehouseOrderImportValidationResponse> {
        const validation = await this.buildValidation(input, filePath);

        return this.toValidationResponse(validation);
    }

    /**
     * Tworzy zamówienie magazynowe z poprawnego importu i przenosi do niego dokument źródłowy.
     *
     * Preconditions:
     *
     * - Plik przechodzi pełną walidację; dla zamówień innych niż wewnętrzne wybrany kontrahent nadal istnieje.
     *
     * Side effects:
     *
     * - Tworzy zamówienie, pozycje oraz brakujące definicje produktów.
     * - Dla zamówienia wewnętrznego tworzy również zamówienia działowe.
     *
     * - Przenosi zaimportowany plik do katalogu dokumentów zamówienia.
     *
     * Touches:
     *
     * - Warehouse / Products / Departments / Uploads.
     *
     * Important:
     *
     * - Jeżeli zapis dokumentu zawiedzie po utworzeniu zamówienia, zależności zamówienia są usuwane, aby nie pozostawić importu bez pliku źródłowego.
     */
    async create(input: {
        request: WarehouseOrderImportRequest;
        filePath: string;
        createdBy: number | null;
        orderStatusId: number;
        itemStatusId: number;
        departmentOrderStatusId?: number;
        laserStatusId?: number;
    }): Promise<WarehouseOrderWithDetails> {
        const validation = await this.buildValidation(input.request, input.filePath);
        if (!validation.valid) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie można utworzyć zamówienia. Popraw dane wskazane w walidacji.',
                true,
                this.toValidationResponse(validation),
            );
        }

        if (
            input.request.orderType === warehouseOrderTypes.internal &&
            (!input.departmentOrderStatusId || !input.laserStatusId)
        ) {
            throw new AppError(
                ErrorNames.INTERNAL_SERVER_ERROR,
                500,
                'Brakuje statusów wymaganych do utworzenia zamówienia wewnętrznego.',
            );
        }

        const contractor = input.request.orderType === warehouseOrderTypes.internal
            ? null
            : await this.repository.findContractorById(input.request.contractorId!);
        if (input.request.orderType !== warehouseOrderTypes.internal && !contractor) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono aktywnego kontrahenta.');
        }

        const orderNumber = input.request.orderType === warehouseOrderTypes.internal
            ? await this.createInternalOrderNumber()
            : await this.createOrderNumber(contractor!.id, contractor!.name);
        if (await this.repository.orderNumberExists(orderNumber)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Numer zamówienia magazynowego już istnieje.');
        }

        let createdOrder: WarehouseOrderWithDetails | null = null;

        try {
            createdOrder = await this.repository.createImportedOrder({
                contractorId: contractor?.id ?? null,
                orderNumber,
                orderType: input.request.orderType,
                dateTo: new Date(input.request.dateTo),
                noContainers: input.request.noContainers,
                invertedPacking: input.request.invertedPacking,
                createdBy: input.createdBy,
                orderStatusId: input.orderStatusId,
                itemStatusId: input.itemStatusId,
                departmentOrderStatusId: input.departmentOrderStatusId ?? null,
                laserStatusId: input.laserStatusId ?? null,
                items: validation.items.map((item) => ({
                    skuCode: item.skuCode,
                    quantity: item.quantity,
                    sortOrder: item.sortOrder,
                    productId: validation.productIds.get(item.skuCode) ?? null,
                    productDefinition: validation.productIds.has(item.skuCode)
                        ? null
                        : {
                            departmentId: validation.departmentIds.get(item.skuCode)!,
                            model: item.model!,
                    },
                })),
            });
            await this.storeDocument(input.filePath, createdOrder.id);

            return createdOrder;
        } catch (error) {
            if (createdOrder) {
                await this.repository.deleteOrderWithDependencies(createdOrder.id);
            }
            throw error;
        }
    }

    /**
     * Łączy dane z pliku z katalogiem produktów i wykrywa dane potrzebne do utworzenia nowych produktów.
     *
     * Preconditions:
     *
     * - Zamówienie ma termin realizacji; dla zamówień innych niż wewnętrzne kontrahent musi istnieć.
     *
     * Side effects:
     *
     * - Brak; zwraca komplet błędów i rozstrzygnięć wymaganych przez późniejsze tworzenie importu.
     *
     * Important:
     *
     * - Dział dla nieznanego SKU jest rozpoznawany po slug-u, nazwie albo skrócie, dlatego kolejność i normalizacja aliasów muszą pozostać zgodne z katalogiem działów.
     */
    private async buildValidation(
        input: WarehouseOrderImportRequest,
        filePath: string,
    ): Promise<WarehouseOrderImportValidation> {
        const contractor = input.orderType === warehouseOrderTypes.internal
            ? null
            : await this.repository.findContractorById(input.contractorId!);
        if (input.orderType !== warehouseOrderTypes.internal && !contractor) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono aktywnego kontrahenta.');
        }

        if (!input.dateTo) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Podaj termin realizacji zamówienia.');
        }

        const parsedImport = await parseImportFile(filePath, input);
        const issues: WarehouseOrderImportIssue[] = [...parsedImport.issues];
        const products = await this.repository.findProductsBySkuCodes(
            parsedImport.items.map((item) => item.skuCode),
        );
        const productsBySku = new Map(products.map((product) => [product.skuCode.toUpperCase(), product]));
        const departments = await this.repository.findActiveDepartments();
        const departmentsByAlias = new Map<string, number>();

        departments.forEach((department) => {
            [department.slug, department.name, department.shortcut]
                .filter((value): value is string => Boolean(value))
                .forEach((value) => departmentsByAlias.set(value.trim().toLocaleLowerCase('pl-PL'), department.id));
        });

        const productIds = new Map<string, number>();
        const departmentIds = new Map<string, number>();
        const newProducts: Array<{ skuCode: string; model: string; department: string }> = [];

        for (const item of parsedImport.items) {
            const product = productsBySku.get(item.skuCode);
            if (product) {
                productIds.set(item.skuCode, product.id);
                continue;
            }

            const departmentId = item.department
                ? departmentsByAlias.get(item.department.trim().toLocaleLowerCase('pl-PL'))
                : undefined;

            if (!item.department) {
                issues.push({
                    row: item.sourceRows[0] ?? null,
                    field: 'department',
                    message: `Produkt ${item.skuCode} nie istnieje. Wskaż kolumnę dział i uzupełnij jej wartość.`,
                });
            } else if (!departmentId) {
                issues.push({
                    row: item.sourceRows[0] ?? null,
                    field: 'department',
                    message: `Nie rozpoznano działu „${item.department}” dla SKU ${item.skuCode}.`,
                });
            }

            if (!item.model) {
                issues.push({
                    row: item.sourceRows[0] ?? null,
                    field: 'model',
                    message: `Produkt ${item.skuCode} nie istnieje. Wskaż kolumnę nazwy/modelu i uzupełnij jej wartość.`,
                });
            }

            if (departmentId && item.model) {
                departmentIds.set(item.skuCode, departmentId);
                newProducts.push({
                    skuCode: item.skuCode,
                    model: item.model,
                    department: item.department!,
                });
            }
        }

        return {
            valid: issues.length === 0 && parsedImport.items.length > 0,
            itemsCount: parsedImport.items.length,
            resolvedItemsCount: productIds.size,
            newProducts,
            issues,
            items: parsedImport.items,
            productIds,
            departmentIds,
        };
    }

    /** Buduje numer z nazwy kontrahenta, daty UTC i liczby jego zamówień powiększonej o jeden; nie rezerwuje numeru. */
    async createOrderNumber(contractorId: number, company: string): Promise<string> {
        const count = await this.repository.countOrdersByContractor(contractorId);
        const suffix = String(count + 1).padStart(3, '0');
        const date = moment.utc().format('YYYYMMDD');
        const companySlug = company
            .trim()
            .replace(/\s+/g, '-')
            .replace(/[^a-zA-Z0-9-]/g, '')
            .toUpperCase();

        return `${companySlug}-${date}-${suffix}`;
    }

    /** Buduje numer INTERNAL z datą UTC i liczbą zamówień wewnętrznych powiększoną o jeden; nie rezerwuje numeru. */
    async createInternalOrderNumber(): Promise<string> {
        const count = await this.repository.countInternalOrders();
        const suffix = String(count + 1).padStart(3, '0');
        const date = moment.utc().format('YYYYMMDD');

        return `INTERNAL-${date}-${suffix}`;
    }

    private async storeDocument(filePath: string, orderId: number): Promise<string> {
        const documentsDirectory = getUploadDirectory('warehouse', 'orders', String(orderId), 'documents');
        const destination = path.join(documentsDirectory, path.basename(filePath));

        await fs.mkdir(documentsDirectory, { recursive: true });
        await fs.rename(filePath, destination);

        return destination;
    }

    private toValidationResponse(
        validation: WarehouseOrderImportValidation,
    ): WarehouseOrderImportValidationResponse {
        return {
            valid: validation.valid,
            itemsCount: validation.itemsCount,
            resolvedItemsCount: validation.resolvedItemsCount,
            newProducts: validation.newProducts,
            issues: validation.issues,
        };
    }
}

async function parseImportFile(
    filePath: string,
    input: WarehouseOrderImportRequest,
): Promise<{ items: WarehouseImportedItem[]; issues: WarehouseOrderImportIssue[] }> {
    let workbook: XLSX.WorkBook;

    try {
        workbook = XLSX.read(await fs.readFile(filePath), { type: 'buffer' });
    } catch {
        throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Nie udało się odczytać pliku XLSX.');
    }

    const sheetName = workbook.SheetNames[input.mapping.sheetIndex];
    const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
    if (!sheet) {
        throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybrany arkusz nie istnieje w pliku.');
    }

    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        blankrows: true,
        defval: '',
    });
    const issues: WarehouseOrderImportIssue[] = [];
    const itemsBySku = new Map<string, WarehouseImportedItem>();

    rows.slice(input.mapping.dataStartRow).forEach((row, index) => {
        const sourceRow = input.mapping.dataStartRow + index + 1;
        const skuCode = getCell(row, input.mapping.skuColumn).toUpperCase();
        const quantityValue = getCell(row, input.mapping.quantityColumn);
        const department = getOptionalCell(row, input.mapping.departmentColumn);
        const model = getOptionalCell(row, input.mapping.modelColumn);

        if (!skuCode && !quantityValue && !department && !model) return;
        if (!skuCode) {
            issues.push({ row: sourceRow, field: 'sku', message: 'Brakuje SKU.' });
            return;
        }

        const quantity = parseQuantity(quantityValue);
        if (!quantity) {
            issues.push({ row: sourceRow, field: 'quantity', message: 'Ilość musi być dodatnią liczbą całkowitą.' });
            return;
        }

        const existing = itemsBySku.get(skuCode);
        if (existing) {
            existing.quantity += quantity;
            existing.sourceRows.push(sourceRow);
            if (!existing.department && department) existing.department = department;
            if (!existing.model && model) existing.model = model;
            return;
        }

        itemsBySku.set(skuCode, {
            skuCode,
            quantity,
            sortOrder: itemsBySku.size,
            sourceRows: [sourceRow],
            department,
            model,
        });
    });

    if (!itemsBySku.size && !issues.length) {
        issues.push({ row: null, field: 'file', message: 'Plik nie zawiera pozycji zamówienia.' });
    }

    return { items: [...itemsBySku.values()], issues };
}

function getCell(row: unknown[], column: number): string {
    return String(row[column] ?? '').trim();
}

function getOptionalCell(row: unknown[], column: number | null): string | null {
    return column === null ? null : getCell(row, column) || null;
}

function parseQuantity(value: string): number | null {
    const quantity = Number(value.replace(',', '.'));

    return Number.isInteger(quantity) && quantity > 0 ? quantity : null;
}
