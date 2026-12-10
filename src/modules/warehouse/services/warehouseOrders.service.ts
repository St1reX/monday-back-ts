import type { Prisma, WorkflowStatus } from '@prisma/client';
import type { Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import * as XLSX from 'xlsx';

import { orderSocketEvents } from '../../orders/sockets/ordersSocketEvents.const.js';
import { warehouseSocketEvents } from '../sockets/warehouseSocketEvents.const.js';
import { appLogger } from '../../../config/logger/appLogger.js';
import { getUploadDirectory } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';
import {
    warehouseItemStatusCodes,
    warehousePackageStatusCodes,
    warehouseOrderStatusCodes,
    warehouseOrderTypes,
} from '../constants/warehouse.const.js';
import { printJobStatusCodes } from '../../print-jobs/constants/printJobs.const.js';
import { toWarehouseOrderResponse } from '../mappers/warehouseOrder.mapper.js';
import {
    WarehouseOrdersRepository,
    type SmallOrderTransportResult,
    type WarehouseOrderProduct,
    type WarehouseOrderWithDetails,
    type WarehouseOrderForMerge,
} from '../repository/warehouseOrders.repository.js';
import { WarehouseOrderImportService } from './warehouseOrderImport.service.js';
import type {
    CreateWarehouseOrderRequest,
    MergeWarehouseOrdersRequest,
    AddWarehouseOrderItemRequest,
    FinishWarehouseCollectionRequest,
    GetWarehouseOrdersQuery,
    MarkWarehouseOrderReadyForTransportRequest,
    StartWarehouseCollectionRequest,
    WarehouseOrderImportRequest,
} from '../types/requests/warehouseOrders.request.types.js';
import type {
    FinishWarehouseCollectionResponse,
    WarehouseOrderResponse,
    WarehouseOrderMergeResponse,
} from '../types/responses/warehouseOrders.response.types.js';
import type { WarehouseOrderImportValidationResponse } from '../types/warehouseOrderImport.types.js';
import type { UploadedFile } from '../../../types/upload.types.js';
import type { WarehouseOrderFilesUploadResponse } from '../types/responses/warehouseOrderFiles.response.types.js';
import { WarehousePalletsService } from '../../pallets/services/warehousePallets.service.js';
import { palletStatusCodes } from '../../pallets/constants/pallets.const.js';
import { PackageService } from '../../package/services/package.service.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import { NotificationsService } from '../../notifications/services/notifications.service.js';
import {
    broadcastWarehouseChange,
    broadcastWarehouseDepartmentOrdersChange,
} from '../sockets/warehouseSockets.js';
import { broadcastOrderItemsChanged } from '../../orders/sockets/orderItemSockets.js';
import { WarehouseItemsRepository } from '../repository/warehouseItems.repository.js';
import { laserStatusCodes, orderStatusCodes } from '../../orders/constants/orders.const.js';
import { PWPService } from '../../optima/pwp/pwp.service.js';

const mergedOrderFilePrefix = 'warehouse-merge--';

const warehouseOrdersRepository = new WarehouseOrdersRepository();
const warehouseItemsRepository = new WarehouseItemsRepository();
const notificationsService = new NotificationsService();
const warehouseOrderImportService = new WarehouseOrderImportService(
    warehouseOrdersRepository,
);
const warehousePalletsService = new WarehousePalletsService();
const packageService = new PackageService();
const pwpService = new PWPService();

export class WarehouseOrdersService {
    /** Zwraca zamówienia według archiwizacji i opcjonalnego aktywnego statusu, od najnowszych. */
    async getOrders(
        query: GetWarehouseOrdersQuery,
    ): Promise<WarehouseOrderResponse[]> {
        if (query.status) await this.ensureOrderStatusExists(query.status);

        const orders = await warehouseOrdersRepository.findOrders(query);

        return orders.map((order) => toWarehouseOrderResponse(order));
    }

    /** Zwraca szczegółowy widok zamówienia; zgłasza błąd, jeśli zamówienie nie istnieje. */
    async getOrder(id: number): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);

        return toWarehouseOrderResponse(order, true);
    }

    /**
     * Dodaje produkt w statusie dozwolonym na obecnym etapie, sprawdzając wymagane przypisanie paczki lub palety.
     * Dla pozycji produkcyjnych tworzy lub uzupełnia zamówienie działowe; gotowy dział nie przyjmuje pozycji „w produkcji”.
     * Zamówienie oczekujące na transport cofa do produkcji braków; po zapisie powiadamia zmienione pozycje działowe socketami.
     */
    async addItem(
        id: number,
        input: AddWarehouseOrderItemRequest,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        const product = await warehouseOrdersRepository.findProductById(input.productId);
        if (!product) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono wybranego produktu.');
        }
        const collectionStatuses = [
            warehouseOrderStatusCodes.new,
            warehouseOrderStatusCodes.readyForCollection,
            warehouseOrderStatusCodes.collecting,
        ];
        const productionStatuses = [
            warehouseOrderStatusCodes.inProductionShortages,
            warehouseOrderStatusCodes.waitingForTransport,
        ];
        const orderStatus = order.workflowStatus.code;
        if (![...collectionStatuses, ...productionStatuses].includes(orderStatus as never)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Do tego zamówienia nie można już dodawać pozycji.');
        }

        const isProductionStage = productionStatuses.includes(orderStatus as never);
        const allowedItemStatuses = isProductionStage
            ? [warehouseItemStatusCodes.collected, warehouseItemStatusCodes.inProduction, warehouseItemStatusCodes.productionReady]
            : [warehouseItemStatusCodes.notCollected, warehouseItemStatusCodes.collected];
        if (!allowedItemStatuses.includes(input.statusCode as never)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wybrany status nie jest dostępny na obecnym etapie zamówienia.');
        }

        const departmentAlreadyReady = order.departmentOrders.some(
            (departmentOrder) =>
                departmentOrder.department.id === product.department.id &&
                Boolean(departmentOrder.workflowStatus?.isTerminal),
        );
        if (
            input.statusCode === warehouseItemStatusCodes.inProduction &&
            departmentAlreadyReady
        ) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Dział zgłosił już gotowość. Możesz dodać wyłącznie pozycję gotową na produkcji.',
            );
        }

        const requiresCarrier =
            order.orderType !== warehouseOrderTypes.internal &&
            [warehouseItemStatusCodes.collected, warehouseItemStatusCodes.productionReady].includes(input.statusCode as never);
        let palletId: number | null = null;
        let packageId: number | null = null;
        if (requiresCarrier && order.orderType === warehouseOrderTypes.small) {
            if (order.noContainers) {
                if (input.statusCode === warehouseItemStatusCodes.collected) {
                    packageId = await warehouseItemsRepository.findVirtualPackageId(id);
                    if (!packageId) {
                        throw new AppError(ErrorNames.CONFLICT, 409, 'Brakuje paczki P01 dla trybu bez paczek.');
                    }
                }
            } else {
                if (!input.packageId) {
                    throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wskaż paczkę dla dodawanej pozycji.');
                }
                if (!await warehouseItemsRepository.warehousePackageExists(id, input.packageId)) {
                    throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Wskazana paczka nie należy do tego zamówienia.');
                }
                packageId = input.packageId;
            }
        }
        if (requiresCarrier && order.orderType === warehouseOrderTypes.bulk) {
            palletId = order.noContainers
                ? await warehouseItemsRepository.findVirtualPalletId(id)
                : input.palletId ?? null;
            if (!palletId) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wskaż paletę dla dodawanej pozycji.');
            }
            if (!await warehouseItemsRepository.warehousePalletExists(id, palletId)) {
                throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Wskazana paleta nie należy do tego zamówienia.');
            }
        }

        const createsDepartmentItem = [
            warehouseItemStatusCodes.inProduction,
            warehouseItemStatusCodes.productionReady,
        ].includes(input.statusCode as never);
        const isProductionReady = input.statusCode === warehouseItemStatusCodes.productionReady;
        const [itemStatus, activeDepartmentStatus, terminalDepartmentStatus, departmentItemStatus, laserStatus] = await Promise.all([
            this.ensureItemStatusExists(input.statusCode),
            createsDepartmentItem && !isProductionReady
                ? warehouseOrdersRepository.findDepartmentOrderStatusByCode(orderStatusCodes.active)
                : Promise.resolve(null),
            isProductionReady
                ? warehouseOrdersRepository.findTerminalDepartmentOrderStatus(product.department.id)
                : Promise.resolve(null),
            isProductionReady
                ? warehouseOrdersRepository.findTerminalDepartmentItemStatus(product.department.id)
                : Promise.resolve(null),
            createsDepartmentItem
                ? warehouseOrdersRepository.findLaserStatusByCode(
                    isProductionReady ? laserStatusCodes.cut : laserStatusCodes.waiting,
                )
                : Promise.resolve(null),
        ]);
        const departmentStatus = isProductionReady ? terminalDepartmentStatus : activeDepartmentStatus;
        if (createsDepartmentItem && (!departmentStatus || !laserStatus || (isProductionReady && !departmentItemStatus))) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 500, 'Brakuje statusów wymaganych do dodania pozycji działowej.');
        }
        const resetOrderStatus = orderStatus === warehouseOrderStatusCodes.waitingForTransport
            ? await this.ensureOrderStatusExists(warehouseOrderStatusCodes.inProductionShortages)
            : null;
        const resetVirtualPackageStatus = resetOrderStatus && order.orderType === warehouseOrderTypes.small && order.noContainers
            ? await this.ensurePackageStatusExists(warehousePackageStatusCodes.notReady)
            : null;

        const result = await warehouseOrdersRepository.addItem({
            orderId: id,
            expectedOrderStatusId: order.statusId,
            productId: input.productId,
            quantity: input.quantity,
            warehouseItemStatusId: itemStatus.id,
            palletId,
            packageId,
            departmentOrderStatusId: departmentStatus?.id ?? null,
            departmentItemStatusId: departmentItemStatus?.id ?? null,
            laserStatusId: laserStatus?.id ?? null,
            departmentOrderIsTerminal: createsDepartmentItem ? isProductionReady : null,
            resetOrderStatusId: resetOrderStatus?.id ?? null,
            ...(resetVirtualPackageStatus && { resetVirtualPackageStatusId: resetVirtualPackageStatus.id }),
        });
        if (result === 'department_ready') {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Dział zgłosił już gotowość. Możesz dodać wyłącznie pozycję gotową na produkcji.');
        }
        if (result === 'order_status_changed') {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Status zamówienia zmienił się w trakcie dodawania pozycji.');
        }

        const itemIdsByOrder = new Map<number, number[]>();
        result.changedDepartmentOrderItems.forEach(({ orderId, itemId }) => {
            itemIdsByOrder.set(orderId, [...(itemIdsByOrder.get(orderId) ?? []), itemId]);
        });
        itemIdsByOrder.forEach((itemIds, orderId) => {
            broadcastOrderItemsChanged(orderId, itemIds, toSocketActor(user), { sourceClientId });
        });

        return toWarehouseOrderResponse(result.order, true);
    }

    /**
     * Potwierdza już zapisane przez Multera pliki po sprawdzeniu istnienia zamówienia pod blokadą wspólną ze scalaniem.
     * Zwraca metadane plików; sprzątaniem świeżych plików po błędzie zajmuje się kontroler.
     */
    async uploadOrderFiles(
        id: number,
        files: UploadedFile[],
    ): Promise<WarehouseOrderFilesUploadResponse> {
        // Multer has already stored the files. Serialize acknowledgement with merges;
        // the controller removes the fresh files if the order was deleted meanwhile.
        await warehouseOrdersRepository.withCollectionTransaction(id, async (transaction) => {
            await this.ensureOrderExists(id, transaction);
        });

        return { orderId: id, files };
    }

    /**
     * Przygotowuje katalog, nazwę ZIP-a i listę dokumentów zamówienia z rozróżnieniem powtarzających się nazw.
     * Przy błędzie odczytu katalogu zwraca pustą listę; samo archiwum tworzy kod wywołujący.
     */
    async getOrderFilesArchive(id: number): Promise<{
        archiveName: string;
        directory: string;
        files: Array<{ fileName: string; archiveName: string }>;
    }> {
        const order = await this.ensureOrderExists(id);
        const directory = getUploadDirectory('warehouse', 'orders', String(id), 'documents');
        let entries: Dirent[] = [];

        try {
            entries = await fs.readdir(directory, { withFileTypes: true });
        } catch {
            entries = [];
        }
        const archiveNames = new Map<string, number>();
        const files = entries
            .filter((entry) => entry.isFile())
            .map((entry) => {
                const separatorIndex = entry.name.indexOf('--');
                const originalName = separatorIndex >= 0
                    ? entry.name.slice(separatorIndex + 2)
                    : entry.name;
                const occurrence = archiveNames.get(originalName) ?? 0;
                archiveNames.set(originalName, occurrence + 1);
                const extension = path.extname(originalName);
                const baseName = path.basename(originalName, extension);

                return {
                    fileName: entry.name,
                    archiveName: occurrence
                        ? `${baseName} (${occurrence + 1})${extension}`
                        : originalName,
                };
            });
        const safeOrderNumber = order.orderNumber.replace(/[^a-zA-Z0-9._-]/g, '_');

        return {
            archiveName: `${safeOrderNumber || `zamowienie-${id}`}-pliki.zip`,
            directory,
            files,
        };
    }

    /** Zwraca aktywne globalne statusy pozycji magazynowych, uporządkowane według kolejności i ID. */
    async getItemStatuses(): Promise<StatusResponse[]> {
        const statuses = await warehouseOrdersRepository.findItemStatuses();

        return statuses.map(toStatusResponse);
    }

    /**
     * Tworzy nowe zamówienie magazynowe z pozycjami katalogowymi.
     *
     * Preconditions:
     *
     * - Wszystkie produkty z wejścia istnieją.
     *
     * - Numer zamówienia jest unikalny; przy braku numeru jest generowany dla kontrahenta albo jako numer wewnętrzny.
     *
     * Side effects:
     *
     * - Tworzy zamówienie wraz z pozycjami w początkowych statusach workflow.
     * - Zamówienie wewnętrzne kieruje od razu do produkcji, tworząc zamówienia działowe i powiadomienia dla działów.
     */
    async createOrder(
        input: CreateWarehouseOrderRequest,
        user: AppUser | undefined,
    ): Promise<WarehouseOrderResponse> {
        const contractor = input.contractorId
            ? await warehouseOrdersRepository.findContractorById(input.contractorId)
            : null;
        if (input.contractorId && !contractor) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono aktywnego kontrahenta.');
        }
        const products = await this.resolveProducts(input);
        const orderNumber =
            input.orderNumber ||
            (input.orderType === warehouseOrderTypes.internal
                ? await warehouseOrderImportService.createInternalOrderNumber()
                : await warehouseOrderImportService.createOrderNumber(contractor!.id, contractor!.name));

        if (await warehouseOrdersRepository.orderNumberExists(orderNumber)) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Numer zamówienia magazynowego już istnieje.',
            );
        }

        const order = input.orderType === warehouseOrderTypes.internal
            ? await this.createInternalOrder(input, orderNumber, products, user)
            : await this.createStandardOrder(input, orderNumber, products, user);

        await this.notifyDepartmentsAboutWarehouseTransfer(order, user?.id);

        return toWarehouseOrderResponse(order, true);
    }

    /** Zwraca wynik walidacji pliku importu i mapowania kolumn bez tworzenia zamówienia ani produktów. */
    async validateImport(
        input: WarehouseOrderImportRequest,
        filePath: string,
    ): Promise<WarehouseOrderImportValidationResponse> {
        return warehouseOrderImportService.validate(input, filePath);
    }

    /**
     * Dobiera statusy i tworzy zamówienie z ponownie zweryfikowanego importu, zachowując dokument źródłowy.
     * Zamówienie wewnętrzne kieruje od razu do produkcji; po utworzeniu powiadamia działy powiązanych zamówień.
     */
    async createOrderFromImport(
        input: WarehouseOrderImportRequest,
        filePath: string,
        user: AppUser | undefined,
    ): Promise<WarehouseOrderResponse> {
        const isInternalOrder = input.orderType === warehouseOrderTypes.internal;
        const [orderStatus, itemStatus, departmentOrderStatus, laserStatus] = await Promise.all([
            this.ensureOrderStatusExists(
                isInternalOrder
                    ? warehouseOrderStatusCodes.inProductionShortages
                    : warehouseOrderStatusCodes.new,
            ),
            this.ensureItemStatusExists(
                isInternalOrder
                    ? warehouseItemStatusCodes.inProduction
                    : warehouseItemStatusCodes.notCollected,
            ),
            isInternalOrder
                ? warehouseOrdersRepository.findDepartmentOrderStatusByCode('ACTIVE')
                : Promise.resolve(null),
            isInternalOrder
                ? warehouseOrdersRepository.findLaserStatusByCode('LASER_WAITING')
                : Promise.resolve(null),
        ]);
        if (isInternalOrder && (!departmentOrderStatus || !laserStatus)) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Brakuje statusów wymaganych do utworzenia zamówienia wewnętrznego.',
            );
        }
        const order = await warehouseOrderImportService.create({
            request: input,
            filePath,
            createdBy: user?.id ?? null,
            orderStatusId: orderStatus.id,
            itemStatusId: itemStatus.id,
            departmentOrderStatusId: departmentOrderStatus?.id,
            laserStatusId: laserStatus?.id,
        });

        await this.notifyDepartmentsAboutWarehouseTransfer(order, user?.id);

        return toWarehouseOrderResponse(order, true);
    }

    /** Przenosi nowe zamówienie do gotowych do zbierania; zamówienia wewnętrzne nie korzystają z tego etapu. */
    async sendToCollection(id: number, user: AppUser | undefined): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        this.ensureStatus(order.workflowStatus.code, warehouseOrderStatusCodes.new);
        if (order.orderType === warehouseOrderTypes.internal) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Zamówienie wewnętrzne nie przechodzi przez etap zbierania.');
        }
        const status = await this.ensureOrderStatusExists(warehouseOrderStatusCodes.readyForCollection);

        const updatedOrder = await warehouseOrdersRepository.setReadyForCollection({
            orderId: id,
            statusId: status.id,
        });


        return toWarehouseOrderResponse(updatedOrder, true);
    }

    /**
     * Rozpoczyna zbieranie zamówienia i jednorazowo ustala model pakowania.
     *
     * Preconditions:
     *
     * - Zamówienie jest gotowe do zbierania albo ma już otwarte zbieranie.
     *
     * - Dla sesji zbierania wymagany jest zalogowany użytkownik.
     *
     * Side effects:
     *
     * - Ustawia status zbierania, opcjonalnie tworzy sesję oraz przygotowuje P01 lub M01 w trybie bez paczek lub palet.
     * - Przy pierwszym rozpoczęciu z inwersją oznacza wszystkie pozycje jako zebrane i przypisuje je do M01.
     *
     * Touches:
     *
     * - Warehouse / Pallets / Collection sessions.
     *
     * Important:
     *
     * - Deklaracja z momentu tworzenia blokuje wybór trybu. Po rozpoczęciu zbierania nie można już zmienić trybu ani inwersji.
     */
    async startCollection(
        id: number,
        input: StartWarehouseCollectionRequest,
        user: AppUser | undefined,
    ): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        if (order.archivedAt) throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można rozpocząć zarchiwizowanego zamówienia.');
        if (order.orderType === warehouseOrderTypes.internal) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Zamówienie wewnętrzne nie przechodzi przez etap zbierania.');
        }
        if (![warehouseOrderStatusCodes.readyForCollection, warehouseOrderStatusCodes.collecting].includes(order.workflowStatus.code as never)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Zbieranie można rozpocząć wyłącznie dla zamówienia gotowego do zbierania.');
        }
        if (input.createSession && !user) throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Sesja zbierania wymaga zalogowanego użytkownika.');
        const noContainers = input.noContainers ?? order.noContainers ?? false;
        const invertedPacking = input.invertedPacking ?? order.invertedPacking;
        const isSmallOrder = order.orderType === warehouseOrderTypes.small;
        if (isSmallOrder && invertedPacking) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Inwersja jest dostępna tylko dla zamówień standardowych.');
        }
        if (order.noContainers !== null && !order.packingStartedAt && noContainers !== order.noContainers) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można zmienić trybu pakowania zadeklarowanego przy tworzeniu zamówienia.');
        }
        if (invertedPacking && !noContainers) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Inwersja pakowania jest dostępna tylko w trybie bez palet.');
        }
        if (order.packingStartedAt && (
            noContainers !== (order.noContainers ?? false) ||
            invertedPacking !== order.invertedPacking
        )) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Tryb pakowania można wybrać wyłącznie przy pierwszym rozpoczęciu zbierania.');
        }
        const collectingStatus = await this.ensureOrderStatusExists(warehouseOrderStatusCodes.collecting);
        const collectedItemStatus = invertedPacking
            ? await this.ensureItemStatusExists(warehouseItemStatusCodes.collected)
            : null;
        const virtualPalletStatus = noContainers && !isSmallOrder
            ? await warehouseOrdersRepository.findPalletStatusByCode(palletStatusCodes.inProgress)
            : null;
        if (noContainers && !isSmallOrder && !virtualPalletStatus) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 500, 'Brakuje statusu początkowego palety magazynowej.');
        }
        const virtualPackageStatus = noContainers && isSmallOrder
            ? await this.ensurePackageStatusExists(warehousePackageStatusCodes.notReady)
            : null;
        const updatedOrder = await warehouseOrdersRepository.startCollection({
            orderId: id,
            collectingStatusId: collectingStatus.id,
            createSession: input.createSession,
            userId: user?.id ?? null,
            noContainers,
            invertedPacking,
            collectedItemStatusId: collectedItemStatus?.id ?? null,
            virtualPalletStatusId: virtualPalletStatus?.id ?? null,
            ...(virtualPackageStatus && { virtualPackageStatusId: virtualPackageStatus.id }),
        });
        if (!updatedOrder) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Zbieranie można rozpocząć wyłącznie dla zamówienia gotowego do zbierania.');
        }
        return toWarehouseOrderResponse(updatedOrder, true);
    }

    /**
     * Kończy sesję zbierania, a po zamknięciu wszystkich sesji przekazuje niezebrane pozycje do produkcji.
     *
     * Preconditions:
     *
     * - Zamówienie jest w trakcie zbierania.
     *
     * - Użytkownik kończący sesję jest zalogowany, chyba że operacja jest wymuszona.
     *
     * Side effects:
     *
     * - Zamyka sesję użytkownika, a przy wymuszeniu wszystkie aktywne sesje; status zamówienia zmienia po zakończeniu ostatniej sesji.
     *
     * - Tworzy zamówienia działowe dla niezebranych pozycji oraz oznacza je jako produkowane.
     * - Odejmuje zebrane ilości od lokalnego stanu i po zatwierdzeniu transakcji wysyła jedno PWP do Optimy.
     * - Po dystrybucji wysyła sockety i tworzy powiadomienia dla działów.
     *
     * Touches:
     *
     * - Warehouse / Orders / Lasers / Collection sessions.
     *
     * Important:
     *
     * - Dystrybucja do produkcji uruchamia się dopiero po zakończeniu ostatniej aktywnej sesji, aby równoległe zbieranie nie tworzyło duplikatów.
     */
    async finishCollection(
        id: number,
        input: FinishWarehouseCollectionRequest,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<FinishWarehouseCollectionResponse> {
        if (!input.force && !user) throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Zakończenie sesji wymaga zalogowanego użytkownika.');

        const { order, dispatchedItems } = await warehouseOrdersRepository.withCollectionTransaction(id, async (transaction) => {
            const currentOrder = await this.ensureOrderExists(id, transaction);
            this.ensureStatus(currentOrder.workflowStatus.code, warehouseOrderStatusCodes.collecting);
            const pendingSessions = await warehouseOrdersRepository.finishCollectionSession(
                { orderId: id, userId: user?.id ?? null, force: input.force }, transaction,
            );
            if (pendingSessions === null) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Nie masz aktywnej sesji zbierania dla tego zamówienia.');
            }
            if (pendingSessions > 0) return { order: currentOrder, dispatchedItems: null };

            const orderStatus = await this.ensureOrderStatusExists(warehouseOrderStatusCodes.inProductionShortages, transaction);
            const departmentOrders = this.getUncollectedItemDistribution(currentOrder);
            if (!departmentOrders.length) {
                const order = await warehouseOrdersRepository.completeCollectionWithoutShortages(id, orderStatus.id, transaction);
                return { order, dispatchedItems: null };
            }

            const itemStatus = await this.ensureItemStatusExists(warehouseItemStatusCodes.inProduction, transaction);
            const departmentStatus = await warehouseOrdersRepository.findDepartmentOrderStatusByCode(orderStatusCodes.active, transaction);
            const laserStatus = await warehouseOrdersRepository.findLaserStatusByCode(laserStatusCodes.waiting, transaction);
            if (!departmentStatus || !laserStatus) {
                throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 500, 'Brakuje statusów wymaganych do przekazania pozycji do produkcji.');
            }

            return warehouseOrdersRepository.distributeUncollectedItems({
                orderId: id,
                orderStatusId: orderStatus.id,
                warehouseItemStatusId: itemStatus.id,
                departmentOrderStatusId: departmentStatus.id,
                laserStatusId: laserStatus.id,
                contractorId: currentOrder.contractorId,
                dateTo: currentOrder.dateTo,
                departmentOrders,
            }, transaction);
        });
        if (!dispatchedItems) return toWarehouseOrderResponse(order, true);

        let pwpError: string | undefined;
        if (dispatchedItems.length) {
            const quantities = new Map<number, number>();
            for (const { productId, quantity } of dispatchedItems) {
                quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
            }
            const products = [...quantities].map(([productId, quantity]) => ({ productId, quantity }));
            try {
                await pwpService.PWPAdd({ products }, { updateLocalStock: false });
            } catch (error) {
                pwpError = 'Nie udało się potwierdzić przyjęcia PWP w Optimie.';
                appLogger.error('Nie udało się potwierdzić przyjęcia PWP po zakończeniu zbierania.', {
                    warehouseOrderId: id,
                    cause: error instanceof Error ? error.message : String(error),
                });
            }
        }

        broadcastWarehouseDepartmentOrdersChange({
            eventName: orderSocketEvents.ordersChanged,
            warehouseOrderId: order.id,
            departmentOrders: order.departmentOrders.map((departmentOrder) => ({
                id: departmentOrder.id,
                departmentSlug: departmentOrder.department.slug,
            })),
            actor: toSocketActor(user),
            sourceClientId,
        });
        await this.notifyDepartmentsAboutWarehouseTransfer(order, user?.id);
        return { ...toWarehouseOrderResponse(order, true), ...(pwpError && { pwpError }) };
    }

    /**
     * Finalizuje pakowanie i przygotowuje zamówienie magazynowe do transportu.
     *
     * Preconditions:
     *
     * - Wszystkie zamówienia działowe powiązane z brakami są zakończone.
     *
     * - Dla małego zamówienia podano wagi paczek wymagających przygotowania i klienta druku, jeśli są takie paczki.
     * - Dla pozostałych podano wagi palet lub deklarację trybu bez palet.
     *
     * Side effects:
     *
     * - W trybie bez paczek przypisuje wszystkie pozycje do P01 i oznacza paczkę jako gotową.
     * - Dla fizycznych paczek, które nie są gotowe, generuje brakujące etykiety, zapisuje wagi i tworzy zadania druku.
     * - Dla pozostałych zapisuje wagi palet lub tworzy palety z deklaracji; przełącza zamówienie do oczekiwania na transport.
     *
     * Touches:
     *
     * - Warehouse / Packages / Pallets / Orders / Print jobs.
     *
     * Important:
     *
     * - Ścieżka końcowa zależy od typu i trybu pakowania zamówienia; nie należy jej ujednolicać bez zachowania tych rozgałęzień.
     */
    async markReadyForTransport(id: number, input: MarkWarehouseOrderReadyForTransportRequest, user: AppUser | undefined): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        this.ensureStatus(order.workflowStatus.code, warehouseOrderStatusCodes.inProductionShortages);
        if (order.orderType === warehouseOrderTypes.small && order.noContainers) {
            const [waitingStatus, readyPackageStatus] = await Promise.all([
                this.ensureOrderStatusExists(warehouseOrderStatusCodes.waitingForTransport),
                this.ensurePackageStatusExists(warehousePackageStatusCodes.ready),
            ]);
            const updatedOrder = await warehouseOrdersRepository.withCollectionTransaction(id, async (transaction) => {
                const currentOrder = await this.ensureOrderExists(id, transaction);
                this.ensureStatus(currentOrder.workflowStatus.code, warehouseOrderStatusCodes.inProductionShortages);
                this.ensureVirtualPackageOrderCanShip(currentOrder);
                return warehouseOrdersRepository.prepareVirtualPackageTransport({
                    orderId: id,
                    readyPackageStatusId: readyPackageStatus.id,
                    waitingOrderStatusId: waitingStatus.id,
                }, transaction);
            });
            return toWarehouseOrderResponse(updatedOrder, true);
        }
        const pendingDepartmentOrders = order.departmentOrders.some(
            (departmentOrder) => !departmentOrder.workflowStatus?.isTerminal,
        );
        if (pendingDepartmentOrders) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wszystkie zamówienia działowe muszą osiągnąć status terminalny.');
        }
        if (order.orderType === warehouseOrderTypes.small) {
            const needsPackagePreparation = order.packages.some(
                (warehousePackage) => warehousePackage.workflowStatus.code !== warehousePackageStatusCodes.ready,
            );
            const printClientId = input.printClientId;
            if (needsPackagePreparation && !printClientId) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz klienta druku dla etykiet paczek.');
            }
            const waitingOrderStatus = await this.ensureOrderStatusExists(warehouseOrderStatusCodes.waitingForTransport);
            let packagePreparation;
            if (needsPackagePreparation && printClientId) {
                const [readyPackageStatus, pendingPrintStatus] = await Promise.all([
                    this.ensurePackageStatusExists(warehousePackageStatusCodes.ready),
                    this.ensurePrintJobStatusExists(printJobStatusCodes.pending),
                ]);
                await packageService.prepareMissingLabelsForTransport(id, input.packages, user);
                packagePreparation = {
                    printClientId,
                    readyPackageStatusId: readyPackageStatus.id,
                    pendingPrintStatusId: pendingPrintStatus.id,
                };
            }
            const result = await warehouseOrdersRepository.markSmallOrderReadyForTransport({
                orderId: id,
                packages: input.packages,
                waitingOrderStatusId: waitingOrderStatus.id,
                packagePreparation,
            });
            const updatedOrder = this.getSmallOrderTransportResult(result);

            return toWarehouseOrderResponse(updatedOrder, true);
        }
        if (input.pallets.length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                order.noContainers
                    ? 'Dodaj co najmniej jedną deklarację wagi palety.'
                    : 'Uzupełnij ręczne wagi wszystkich palet.',
            );
        }
        if (order.noContainers) {
            return warehousePalletsService.finalizeNoPalletsTransport(
                id,
                { pallets: input.pallets.map(({ manualWeightKg }) => ({ manualWeightKg })) },
                user,
            );
        }

        const pallets = input.pallets.map((pallet) => {
            if (pallet.palletId) return { palletId: pallet.palletId, manualWeightKg: pallet.manualWeightKg };

            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Każda paleta musi mieć identyfikator.');
        });
        return warehousePalletsService.finalizePalletsTransport(id, { pallets }, user);
    }

    /**
     * Oznacza zamówienie oczekujące na transport jako wysłane i archiwizuje je wraz z zamówieniami działowymi.
     * Wewnętrzne i małe bez paczek można zamknąć już z etapu produkcji braków po ukończeniu zamówień działowych.
     * Po zapisie wysyła sockety zmiany do magazynu i powiązanych działów.
     */
    async ship(
        id: number,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        const canArchiveInternalOrder =
            order.orderType === warehouseOrderTypes.internal &&
            order.workflowStatus.code === warehouseOrderStatusCodes.inProductionShortages;
        const isVirtualPackageOrder = order.orderType === warehouseOrderTypes.small && order.noContainers;
        if (!canArchiveInternalOrder && !isVirtualPackageOrder) {
            this.ensureStatus(order.workflowStatus.code, warehouseOrderStatusCodes.waitingForTransport);
        }
        if (canArchiveInternalOrder && order.departmentOrders.some(
            (departmentOrder) => !departmentOrder.workflowStatus?.isTerminal,
        )) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Wszystkie zamówienia działowe muszą osiągnąć status terminalny przed archiwizacją.',
            );
        }

        const shippedStatus = await this.ensureOrderStatusExists(
            warehouseOrderStatusCodes.shipped,
        );
        const shipInput = {
            orderId: id,
            shippedStatusId: shippedStatus.id,
        };
        const shippedOrder = isVirtualPackageOrder
            ? await warehouseOrdersRepository.withCollectionTransaction(id, async (transaction) => {
                const currentOrder = await this.ensureOrderExists(id, transaction);
                if (currentOrder.workflowStatus.code !== warehouseOrderStatusCodes.waitingForTransport) {
                    this.ensureStatus(currentOrder.workflowStatus.code, warehouseOrderStatusCodes.inProductionShortages);
                }
                this.ensureVirtualPackageOrderCanShip(currentOrder);
                return warehouseOrdersRepository.shipOrder(shipInput, transaction);
            })
            : await warehouseOrdersRepository.shipOrder(shipInput);
        broadcastWarehouseDepartmentOrdersChange({
            eventName: orderSocketEvents.ordersChanged,
            warehouseOrderId: order.id,
            departmentOrders: order.departmentOrders.map((departmentOrder) => ({
                id: departmentOrder.id,
                departmentSlug: departmentOrder.department.slug,
            })),
            actor: toSocketActor(user),
            sourceClientId,
        });

        return toWarehouseOrderResponse(shippedOrder, true);
    }

    private ensureVirtualPackageOrderCanShip(order: WarehouseOrderWithDetails): void {
        if (order.departmentOrders.some((departmentOrder) => !departmentOrder.workflowStatus?.isTerminal)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wszystkie zamówienia działowe muszą osiągnąć status terminalny.');
        }
        if (order.items.some((item) => item.workflowStatus.code === warehouseItemStatusCodes.error)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Rozwiąż błędy pozycji przed przygotowaniem transportu lub wysyłką.');
        }
    }

    /**
     * Scala dwa nierozpoczęte zamówienia zewnętrzne o tym samym kontrahencie, typie i trybie pakowania.
     * W transakcji sumuje ilości tych samych produktów i usuwa zamówienie źródłowe; potem tworzy XLSX i przenosi dokumenty.
     * Błąd obsługi plików zwraca w filesError bez cofania scalenia bazy; wysyła sockety dla obu zamówień.
     */
    async mergeOrders(
        targetOrderId: number,
        input: MergeWarehouseOrdersRequest,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<WarehouseOrderMergeResponse> {
        if (targetOrderId === input.sourceOrderId) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz dwa różne zamówienia.');
        }
        const order = await warehouseOrdersRepository.withMergeTransaction(targetOrderId, input.sourceOrderId, async (transaction) => {
            const target = await warehouseOrdersRepository.findOrderForMerge(targetOrderId, transaction);
            const source = await warehouseOrdersRepository.findOrderForMerge(input.sourceOrderId, transaction);
            if (!target || !source) {
                throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Jedno z zamówień nie istnieje. Odśwież listę zamówień.');
            }
            this.ensureOrderCanBeMerged(target);
            this.ensureOrderCanBeMerged(source);
            if (target.contractorId !== source.contractorId) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Zamówienia muszą mieć tego samego kontrahenta.');
            }
            if (target.orderType !== source.orderType || (target.noContainers ?? false) !== (source.noContainers ?? false) || target.invertedPacking !== source.invertedPacking) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Zamówienia muszą mieć ten sam typ i ustawienia pakowania.');
            }

            const itemsByProduct = new Map<number, { id: number; quantity: number; sortOrder: number }>();
            for (const item of [...target.items, ...source.items]) {
                const existing = itemsByProduct.get(item.productId);
                if (existing) {
                    existing.quantity += item.quantity;
                    if (existing.quantity > 2_147_483_647) {
                        throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Łączna ilość produktu przekracza dozwolony zakres.');
                    }
                } else {
                    itemsByProduct.set(item.productId, { id: item.id, quantity: item.quantity, sortOrder: itemsByProduct.size });
                }
            }
            return warehouseOrdersRepository.mergeOrders(
                target.id, source.id, [...itemsByProduct.values()], transaction,
                target.noContainers ?? source.noContainers,
            );
        });
        // The database merge is committed. File errors do not undo it.
        let filesError: string | null = null;
        try {
            const targetDirectory = getUploadDirectory('warehouse', 'orders', String(order.id), 'documents');
            const sourceDirectory = getUploadDirectory('warehouse', 'orders', String(input.sourceOrderId), 'documents');
            const safeOrderNumber = order.orderNumber.replace(/[^a-zA-Z0-9._-]/g, '_');
            const filename = `${mergedOrderFilePrefix}zamowienie_${safeOrderNumber}_po_scaleniu.xlsx`;
            await fs.mkdir(targetDirectory, { recursive: true });
            const worksheet = XLSX.utils.aoa_to_sheet([
                ['SKU', 'Model', 'Dział', 'Ilość'],
                ...order.items.map((item) => [
                    item.product.skuCode,
                    item.product.model,
                    item.product.department.name,
                    item.quantity,
                ]),
            ]);
            worksheet['!cols'] = [{ wch: 24 }, { wch: 48 }, { wch: 24 }, { wch: 14 }];
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Pozycje');
            // A fixed system filename replaces the previous result on each merge.
            await fs.writeFile(path.join(targetDirectory, filename), XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' }));

            let entries: Dirent[];
            try {
                entries = await fs.readdir(sourceDirectory, { withFileTypes: true });
            } catch (error) {
                if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
                entries = [];
            }
            for (const entry of entries) {
                if (!entry.isFile()) continue;
                const sourcePath = path.join(sourceDirectory, entry.name);
                if (entry.name.startsWith(mergedOrderFilePrefix)) {
                    // The latest workbook above already includes this source's items.
                    await fs.unlink(sourcePath);
                    continue;
                }
                const separatorIndex = entry.name.indexOf('--');
                const originalName = separatorIndex >= 0 ? entry.name.slice(separatorIndex + 2) : entry.name;
                await fs.rename(sourcePath, path.join(targetDirectory, `${randomUUID()}--${originalName}`));
            }
        } catch (error) {
            filesError = 'Zamówienia zostały scalone, ale nie udało się dokończyć obsługi plików. Sprawdź załączniki zamówienia docelowego.';
            appLogger.error('Nie udało się przygotować plików po scaleniu zamówień magazynowych.', {
                targetOrderId,
                sourceOrderId: input.sourceOrderId,
                error: error instanceof Error ? error.message : String(error),
            });
        }
        for (const warehouseOrderId of [targetOrderId, input.sourceOrderId]) {
            broadcastWarehouseChange({ eventName: warehouseSocketEvents.ordersMerged, warehouseOrderId, actor: toSocketActor(user), sourceClientId });
        }
        return { ...toWarehouseOrderResponse(order, true), filesError };
    }

    /** Trwale usuwa niewysłane i niearchiwalne zamówienie wraz z zależnościami oraz zwalnia rezerwacje bufora. */
    async deleteOrder(id: number, user: AppUser | undefined): Promise<void> {
        const order = await this.ensureOrderExists(id);
        if (order.workflowStatus.code === warehouseOrderStatusCodes.shipped || order.archivedAt) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wysłanego zamówienia nie można usunąć.');
        }
        await warehouseOrdersRepository.deleteOrderWithDependencies(id);
    }

    private async createStandardOrder(
        input: CreateWarehouseOrderRequest,
        orderNumber: string,
        products: WarehouseOrderProduct[],
        user: AppUser | undefined,
    ): Promise<WarehouseOrderWithDetails> {
        const orderStatus = await this.ensureOrderStatusExists(warehouseOrderStatusCodes.new);
        const itemStatus = await this.ensureItemStatusExists(warehouseItemStatusCodes.notCollected);

        return warehouseOrdersRepository.createOrder({
            data: input,
            orderNumber,
            orderStatusId: orderStatus.id,
            itemStatusId: itemStatus.id,
            createdBy: user?.id ?? null,
            products,
        });
    }

    private async notifyDepartmentsAboutWarehouseTransfer(order: WarehouseOrderWithDetails, creatorId?: number): Promise<void> {
        const departmentOrders = order.departmentOrders;
        if (!departmentOrders.length) return;

        const firstDepartmentOrder = departmentOrders[0]!;
        const departmentNames = departmentOrders.map((departmentOrder) => departmentOrder.department.name).join(', ');
        await notificationsService.createForDepartments({
            departmentIds: departmentOrders.map((departmentOrder) => departmentOrder.department.id),
            excludeUserId: creatorId,
            title: departmentOrders.length === 1
                ? `Nowe zamówienie w dziale ${firstDepartmentOrder.department.name}`
                : 'Nowe zamówienia w działach',
            message: `Zamówienie ${order.orderNumber} zostało przekazane z magazynu do działów: ${departmentNames}.`,
            link: departmentOrders.length === 1
                ? `/dzialy/${firstDepartmentOrder.department.slug}/zamowienia/${firstDepartmentOrder.id}`
                : `/magazyn/zamowienia/${order.id}`,
        });
    }

    private async createInternalOrder(
        input: CreateWarehouseOrderRequest,
        orderNumber: string,
        products: WarehouseOrderProduct[],
        user: AppUser | undefined,
    ): Promise<WarehouseOrderWithDetails> {
        const [orderStatus, itemStatus, departmentOrderStatus, laserStatus] = await Promise.all([
            this.ensureOrderStatusExists(warehouseOrderStatusCodes.inProductionShortages),
            this.ensureItemStatusExists(warehouseItemStatusCodes.inProduction),
            warehouseOrdersRepository.findDepartmentOrderStatusByCode('ACTIVE'),
            warehouseOrdersRepository.findLaserStatusByCode('LASER_WAITING'),
        ]);
        if (!departmentOrderStatus || !laserStatus) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 500, 'Brakuje statusów wymaganych do utworzenia zamówienia wewnętrznego.');
        }

        return warehouseOrdersRepository.createInternalOrder({
            data: input,
            orderNumber,
            orderStatusId: orderStatus.id,
            itemStatusId: itemStatus.id,
            departmentOrderStatusId: departmentOrderStatus.id,
            laserStatusId: laserStatus.id,
            createdBy: user?.id ?? null,
            products,
        });
    }

    /** Grupuje wyłącznie niezebrane pozycje według działu produktu, nadając nazwy przyszłym zamówieniom działowym. */
    private getUncollectedItemDistribution(order: WarehouseOrderWithDetails): Array<{
        departmentId: number;
        name: string;
        warehouseItemIds: number[];
    }> {
        const itemsByDepartment = new Map<number, {
            slug: string;
            warehouseItemIds: number[];
        }>();

        for (const item of order.items) {
            if (item.workflowStatus.code !== warehouseItemStatusCodes.notCollected) continue;

            const departmentId = item.product.department.id;
            const group = itemsByDepartment.get(departmentId) ?? {
                slug: item.product.department.slug,
                warehouseItemIds: [],
            };
            group.warehouseItemIds.push(item.id);
            itemsByDepartment.set(departmentId, group);
        }

        return [...itemsByDepartment].map(([departmentId, group]) => ({
            departmentId,
            name: `${order.orderNumber}-${group.slug}`,
            warehouseItemIds: group.warehouseItemIds,
        }));
    }

    private getSmallOrderTransportResult(result: SmallOrderTransportResult): WarehouseOrderWithDetails {
        if ('order' in result) return result.order;

        const errors = {
            order_status_changed: [ErrorNames.CONFLICT, 409, 'Status zamówienia zmienił się w trakcie przygotowania transportu.'],
            no_packages: [ErrorNames.VALIDATION_ERROR, 422, 'Dodaj co najmniej jedną paczkę przed przygotowaniem transportu.'],
            missing_package_weights: [ErrorNames.VALIDATION_ERROR, 422, 'Podaj ręczną wagę każdej paczki, która nie jest gotowa.'],
            missing_print_client: [ErrorNames.VALIDATION_ERROR, 422, 'Wybierz klienta druku dla etykiet paczek.'],
            unassigned_collected_items: [ErrorNames.CONFLICT, 409, 'Wszystkie zebrane pozycje muszą być przypisane do paczek.'],
            pending_department_orders: [ErrorNames.CONFLICT, 409, 'Wszystkie zamówienia działowe muszą osiągnąć status terminalny.'],
            incomplete_packages: [ErrorNames.CONFLICT, 409, 'Każda paczka musi zawierać pozycje. Paczki wymagające przygotowania muszą mieć etykiety.'],
            inactive_print_client: [ErrorNames.CONFLICT, 409, 'Wybrany klient druku nie jest aktywnym klientem magazynu.'],
        } as const;
        const [name, status, message] = errors[result.reason];

        throw new AppError(name, status, message);
    }

    private async resolveProducts(
        input: CreateWarehouseOrderRequest,
    ): Promise<WarehouseOrderProduct[]> {
        const products = await Promise.all(
            input.items.map(async (item) => {
                const product = item.productId
                    ? await warehouseOrdersRepository.findProductById(
                          item.productId,
                      )
                    : await warehouseOrdersRepository.findProductBySkuCode(
                          item.skuCode!,
                      );

                if (product) return product;

                throw new AppError(
                    ErrorNames.RESOURCE_NOT_FOUND,
                    404,
                    item.productId
                        ? `Nie znaleziono produktu ID ${item.productId}.`
                        : `Nie znaleziono produktu SKU ${item.skuCode}.`,
                );
            }),
        );

        return products;
    }

    /** Dopuszcza scalenie niepustego zamówienia zewnętrznego przed realizacją, bez nośników, produkcji i błędów pozycji. */
    private ensureOrderCanBeMerged(order: WarehouseOrderForMerge): void {
        const canMergeStatus = order.workflowStatus.code === warehouseOrderStatusCodes.new ||
            order.workflowStatus.code === warehouseOrderStatusCodes.readyForCollection;
        if (order.archivedAt || order.orderType === warehouseOrderTypes.internal || !order.contractorId || !canMergeStatus) {
            throw new AppError(ErrorNames.CONFLICT, 409, `Zamówienie ${order.orderNumber} nie jest dostępne do scalania. Dozwolone są wyłącznie nowe lub gotowe do zbierania zamówienia zewnętrzne z kontrahentem.`);
        }
        if (order.packingStartedAt || order.distributedAt || order.readyAt || order._count.packingSessions || order._count.departmentOrders || order._count.pallets || order._count.packages) {
            throw new AppError(ErrorNames.CONFLICT, 409, `Zamówienie ${order.orderNumber} ma rozpoczętą realizację, sesje zbierania, zamówienia działowe, paczki lub palety.`);
        }
        if (!order.items.length || order.items.some((item) => item.workflowStatus.code !== warehouseItemStatusCodes.notCollected || item.palletId || item.packageId || item.departmentOrderItems.length || item.errorReason)) {
            throw new AppError(ErrorNames.CONFLICT, 409, `Wszystkie pozycje zamówienia ${order.orderNumber} muszą być niezebrane, bez powiązań z produkcją, paczkami i paletami oraz bez błędów.`);
        }
    }

    private async ensureOrderExists(
        id: number,
        transaction?: Prisma.TransactionClient,
    ): Promise<WarehouseOrderWithDetails> {
        const order = await warehouseOrdersRepository.findOrderById(id, transaction);
        if (order) return order;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Nie znaleziono zamówienia magazynowego.',
        );
    }

    private ensureStatus(currentStatus: string, expectedStatus: string): void {
        if (currentStatus === expectedStatus) return;
        throw new AppError(ErrorNames.CONFLICT, 409, `Niedozwolona akcja dla statusu ${currentStatus}.`);
    }

    private async ensureOrderStatusExists(
        code: string,
        transaction?: Prisma.TransactionClient,
    ): Promise<WorkflowStatus> {
        const status =
            await warehouseOrdersRepository.findOrderStatusByCode(code, transaction);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status zamówienia magazynowego nie istnieje.',
        );
    }

    private async ensureItemStatusExists(
        code: string,
        transaction?: Prisma.TransactionClient,
    ): Promise<WorkflowStatus> {
        const status =
            await warehouseOrdersRepository.findItemStatusByCode(code, transaction);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status pozycji magazynowej nie istnieje.',
        );
    }

    private async ensurePackageStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await warehouseOrdersRepository.findPackageStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status paczki magazynowej nie istnieje.');
    }

    private async ensurePrintJobStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await warehouseOrdersRepository.findPrintJobStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status zadania druku nie istnieje.');
    }

}
