import { type WorkflowStatus, NotificationType } from '@prisma/client';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { toSocketActor } from '../../sockets/socketActor.js';
import { NotificationsService } from '../notifications/services/notifications.service.js';
import { PrintJobsService } from '../print-jobs/services/printJobs.service.js';
import { assertDepartmentAccess, getAccessibleDepartmentSlugs } from '../../shared/access/access.service.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import type { AppUser } from '../../types/appUser.types.js';
import { toStatusResponse } from '../statuses/mappers/status.mapper.js';
import type { StatusResponse } from '../statuses/types/responses/statuses.response.types.js';
import {
    recentShortageDuplicateWindowMs,
} from './constants/shortages.const.js';
import { toShortageResponse } from './mappers/shortage.mapper.js';
import {
    ShortagesRepository,
    type ShortageProduct,
    type ShortageWithDetails,
} from './repository/shortages.repository.js';
import {
    broadcastShortageArchived,
    broadcastShortageCreated,
    broadcastShortageUpdated,
} from './sockets/shortageSockets.js';
import type {
    CreateShortageRequest,
    GetShortagesQuery,
    PatchShortageRequest,
    PatchShortageStatusRequest,
} from './types/requests/shortages.request.types.js';
import type { ShortageResponse } from './types/responses/shortages.response.types.js';

const shortagesRepository = new ShortagesRepository();
const notificationsService = new NotificationsService();
const printJobsService = new PrintJobsService();

export class ShortagesService {
    /** Zwraca braki według filtrów zapytania, ograniczone do działów przypisanych użytkownikowi. */
    async getShortages(query: GetShortagesQuery, user: AppUser): Promise<ShortageResponse[]> {
        const shortages = await shortagesRepository.findShortages(
            query,
            getAccessibleDepartmentSlugs(user),
        );

        return shortages.map((shortage) => toShortageResponse(shortage));
    }

    /** Zwraca aktywne globalne statusy braków z pominięciem archiwalnego, według kolejności i ID. */
    async getStatuses(): Promise<StatusResponse[]> {
        const statuses = await shortagesRepository.findStatuses();

        return statuses.map(toStatusResponse);
    }

    /**
     * Rejestruje brak produkcyjny, ręczny albo utworzony z pozycji magazynowej.
     *
     * Preconditions:
     *
     * - Dział i status istnieją; produkt katalogowy jest opcjonalny, a wskazany laser musi istnieć.
     *
     * - Dla produktu lub SKU nie istnieje niearchiwalny albo niedawno aktualizowany lub archiwizowany duplikat, chyba że został jawnie dopuszczony.
     *
     * Side effects:
     *
     * - Tworzy brak wraz z datą cięcia lub zakończenia wynikającą ze statusu oraz, jeśli jest skonfigurowany, zadanie druku.
     *
     * - Wysyła zdarzenie socketowe do działu braku.
     * - Tworzy powiadomienia dla pozostałych użytkowników działu; konfiguracja działu może zastąpić ilość wartością MOQ produktu.
     *
     * Touches:
     *
     * - Shortages / Products / Departments / Print jobs / Notifications / Sockets.
     *
     * Why:
     *
     * - Niearchiwalne duplikaty blokuje niezależnie od ich wieku; okno czasu obejmuje także niedawno aktualizowane lub archiwizowane wpisy.
     * - Zadanie druku i powiadomienia powstają po zapisie braku, bez wspólnej transakcji; ich błąd nie cofa utworzenia braku.
     */
    async createShortage(
        input: CreateShortageRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<ShortageResponse> {
        const product = await this.ensureProductExists({
            productId: input.productId,
            skuCode: input.skuCode,
        });
        const department = await this.ensureDepartmentExists({
            departmentId: product?.departmentId ?? input.departmentId,
            departmentSlug: input.departmentSlug,
        });
        assertDepartmentAccess(user, {
            department: department.slug,
            level: accessLevels.write,
        });
        this.ensureManualShortageCanBeCreated(department.autoCreatePrintJobForShortage, product);
        let status: WorkflowStatus;
        if (input.status) {
            status = await this.ensureStatusExists(input.status);
        } else {
            const initialStatus = await shortagesRepository.findInitialStatus();
            if (!initialStatus) {
                throw new AppError(
                    ErrorNames.INTERNAL_SERVER_ERROR,
                    500,
                    'Konfiguracja braków musi zawierać aktywny status początkowy.',
                );
            }

            status = initialStatus;
        }

        this.ensureStatusCanBeSetManually(status, input.laserId);
        await this.ensureLaserExists(input.laserId);
        await this.ensureUserExists(input.assignedToId);

        const skuCode = input.skuCode ?? product?.skuCode ?? null;
        if (skuCode && !input.allowDuplicate) {
            await this.ensureNoRecentDuplicate({ skuCode, productId: product?.id });
        }

        const quantity = department.overrideShortageQuantityWithMoq && product?.moq && product.moq > 0
            ? product.moq
            : input.quantity;
        const defaultPrintClientId = department.autoCreatePrintJobForShortage && product
            ? this.ensureDefaultPrintClientIsConfigured(department.defaultPrintClientId)
            : null;
        const shortage = await shortagesRepository.createShortage({
            data: { ...input, quantity },
            departmentId: department.id,
            product,
            statusId: status.id,
            createdBy: user?.id ?? null,
            finishedById: status.isTerminal ? user.id : null,
            cutAt: status.isCutStatus ? new Date() : null,
            finishedAt: status.isTerminal ? new Date() : null,
        });

        if (defaultPrintClientId) {
            await printJobsService.createJob({
                printClientId: defaultPrintClientId,
                skuCode: shortage.product?.skuCode ?? shortage.skuCode,
                productName: shortage.product?.model ?? shortage.productName,
                quantity: shortage.quantity,
                isColor: false,
                printSize: 'medium',
            }, null, shortage.id);
        }

        broadcastShortageCreated(shortage.department.slug, shortage.id, toSocketActor(user), { sourceClientId });
        await notificationsService.createForDepartment({
            departmentId: shortage.departmentId,
            excludeUserId: user.id,
            title: `Nowy brak w dziale ${shortage.department.name}`,
            message: shortage.productName ?? shortage.product?.model ?? `Brak #${shortage.id}`,
            link: `/dzialy/${shortage.department.slug}/braki?highlithtRow=${shortage.id}`,
            type: NotificationType.warning,
        });

        return toShortageResponse(shortage);
    }

    /**
     * Aktualizuje brak, jego powiązanie z produktem i działem oraz daty workflow.
     *
     * Preconditions:
     *
     * - Brak nie jest archiwalny; jeśli podano expectedUpdatedAt, przesłana wersja nie jest starsza od zapisanej.
     *
     * - Produkt katalogowy determinuje dział braku.
     *
     * Side effects:
     *
     * - Aktualizuje brak oraz daty cięcia i ukończenia wynikające ze zmiany statusu.
     *
     * - Wysyła zdarzenie socketowe do właściwego działu.
     *
     * Touches:
     *
     * - Shortages / Products / Departments / Sockets.
     *
     * Important:
     *
     * - Wejście w status końcowy zapisuje ukończenie, a wyjście je usuwa. Metoda nie zmienia pozycji magazynowych.
     */
    async patchShortage(
        id: number,
        input: PatchShortageRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<ShortageResponse> {
        const shortage = await this.ensureShortageExists(id);
        assertDepartmentAccess(user, {
            department: shortage.department.slug,
            level: accessLevels.write,
        });
        this.ensureShortageVersion(shortage.updatedAt, input.expectedUpdatedAt);
        const removesCatalogProduct = input.productId === null;
        const requestedProduct = removesCatalogProduct
            ? null
            : input.productId || input.skuCode
              ? await this.ensureProductExists({
                  productId: input.productId,
                  skuCode: input.skuCode,
              })
              : undefined;
        const catalogProduct = requestedProduct ?? (
            shortage.productId && !removesCatalogProduct
                ? await this.ensureProductExists({ productId: shortage.productId })
                : null
        );
        const department = catalogProduct
            ? await this.ensureDepartmentExists({ departmentId: catalogProduct.departmentId, departmentSlug: undefined })
            : input.departmentId || input.departmentSlug
            ? await this.ensureDepartmentExists(input)
            : null;
        if (department) {
            assertDepartmentAccess(user, {
                department: department.slug,
                level: accessLevels.write,
            });
        }
        const status = input.status
            ? await this.ensureStatusExists(input.status)
            : null;

        if (shortage.isArchived) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Nie można edytować zarchiwizowanego braku.');
        }

        const laserId = input.laserId === undefined ? shortage.laserId : input.laserId;
        if (status) this.ensureStatusCanBeSetManually(status, laserId);
        if (input.laserId !== undefined && input.laserId !== shortage.laserId) {
            await this.ensureLaserExists(input.laserId);
        }
        if (status?.isCutStatus) await this.ensureLaserExists(laserId);
        await this.ensureUserExists(input.assignedToId);

        const statusChanged = status && status.code !== shortage.workflowStatus.code;
        const entersTerminalStatus = Boolean(
            statusChanged && status?.isTerminal && !shortage.workflowStatus.isTerminal,
        );
        const leavesTerminalStatus = Boolean(
            statusChanged && !status?.isTerminal && shortage.workflowStatus.isTerminal,
        );
        const updatedShortage = await shortagesRepository.updateShortage(id, {
            ...input,
            departmentId: department?.id,
            product: catalogProduct,
            imagePath: catalogProduct ? undefined : input.imagePath,
            statusId: status?.id,
            cutAt: statusChanged && status.isCutStatus && !shortage.cutAt
                ? new Date()
                : undefined,
            finishedAt: entersTerminalStatus
                ? new Date()
                : leavesTerminalStatus ? null : undefined,
            finishedById: entersTerminalStatus
                ? user.id
                : leavesTerminalStatus ? null : undefined,
        });

        broadcastShortageUpdated(
            updatedShortage.department.slug,
            updatedShortage.id,
            toSocketActor(user),
            { sourceClientId },
        );

        return toShortageResponse(updatedShortage);
    }

    /** Zmienia status przez wspólną ścieżkę edycji braku, zachowując jej walidację, aktualizację dat i powiadomienie socketowe. */
    async patchShortageStatus(
        id: number,
        input: PatchShortageStatusRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<ShortageResponse> {
        return this.patchShortage(id, input, user, sourceClientId);
    }

    /**
     * Archiwizuje brak.
     *
     * Preconditions:
     *
     * - Brak istnieje.
     *
     * Side effects:
     *
     * - Ustawia status archiwalny i kończy brak.
     *
     * - Wysyła zdarzenie archiwizacji przez socket.
     *
     * Touches:
     *
     * - Shortages / Sockets.
     */
    async archiveShortage(
        id: number,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<ShortageResponse> {
        const shortage = await this.ensureShortageExists(id);
        assertDepartmentAccess(user, {
            department: shortage.department.slug,
            level: accessLevels.write,
        });
        if (shortage.isArchived) return toShortageResponse(shortage);

        const archivedStatus = await this.ensureArchiveStatusExists();
        const archivedShortage = await shortagesRepository.archiveShortage({
            shortage,
            archivedStatusId: archivedStatus.id,
            fallbackFinishedById: user.id,
        });

        broadcastShortageArchived(
            archivedShortage.department.slug,
            archivedShortage.id,
            toSocketActor(user),
            { sourceClientId },
        );
        return toShortageResponse(archivedShortage);
    }

    /**
     * Zmienia lub usuwa ścieżkę zdjęcia ręcznego, niearchiwalnego braku po sprawdzeniu dostępu do działu i wysyła socket.
     * Zdjęcia braków katalogowych obsługuje produkt; metoda zapisuje tylko ścieżkę, bez operacji na plikach.
     */
    async setShortageImage(
        id: number,
        imagePath: string | null,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<ShortageResponse> {
        const shortage = await this.ensureShortageExists(id);
        assertDepartmentAccess(user, {
            department: shortage.department.slug,
            level: accessLevels.write,
        });

        if (shortage.isArchived) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Nie można edytować zarchiwizowanego braku.');
        }

        if (shortage.productId) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Zdjęcie braku z produktem katalogowym jest zarządzane w katalogu.',
            );
        }

        const updatedShortage = await shortagesRepository.updateShortage(id, { imagePath });

        broadcastShortageUpdated(
            updatedShortage.department.slug,
            updatedShortage.id,
            toSocketActor(user),
            { sourceClientId },
        );

        return toShortageResponse(updatedShortage);
    }

    private async ensureShortageExists(id: number): Promise<ShortageWithDetails> {
        const shortage = await shortagesRepository.findShortageById(id);
        if (shortage) return shortage;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono braku.');
    }

    /** Odrzuca starszą wersję braku tylko wtedy, gdy podano expectedUpdatedAt. */
    private ensureShortageVersion(updatedAt: Date, expectedUpdatedAt?: string): void {
        if (!expectedUpdatedAt || updatedAt.getTime() <= new Date(expectedUpdatedAt).getTime()) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Brak został zmieniony przez innego użytkownika.',
            true,
            { updatedAt: updatedAt.toISOString() },
        );
    }

    private async ensureDepartmentExists(
        input: Pick<CreateShortageRequest, 'departmentId' | 'departmentSlug'>,
    ) {
        if (!input.departmentId && !input.departmentSlug) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Podaj dział braku.');
        }

        const department = await shortagesRepository.findDepartment(input);
        if (department) return department;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono działu.');
    }

    private async ensureStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await shortagesRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status braku nie istnieje.');
    }

    private async ensureArchiveStatusExists(): Promise<WorkflowStatus> {
        const status = await shortagesRepository.findArchiveStatus();
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Brakuje aktywnego statusu archiwalnego dla braków.');
    }

    /** Ręczne ustawienie statusu nie może archiwizować braku, a status cięcia wymaga przypisanego lasera. */
    private ensureStatusCanBeSetManually(status: WorkflowStatus, laserId: number | null | undefined): void {
        if (status.isArchiveStatus) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Do archiwizacji użyj endpointu archive.',
            );
        }

        if (status.isCutStatus && !laserId) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Przed ustawieniem statusu „wycięte” przypisz laser.');
        }
    }

    private async ensureLaserExists(id?: number | null): Promise<void> {
        if (!id) return;

        const exists = await shortagesRepository.laserExists(id);
        if (exists) return;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono lasera.');
    }

    private async ensureUserExists(id?: number | null): Promise<void> {
        if (!id) return;

        const exists = await shortagesRepository.userExists(id);
        if (exists) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Użytkownik nie istnieje.');
    }

    /** Blokuje duplikat po SKU lub produkcie, jeśli jest niearchiwalny albo był aktualizowany lub archiwizowany w oknie czasu. */
    private async ensureNoRecentDuplicate(input: { skuCode: string; productId?: number }): Promise<void> {
        const updatedAfter = new Date(Date.now() - recentShortageDuplicateWindowMs);
        const duplicate = await shortagesRepository.findRecentDuplicate({
            ...input,
            updatedAfter,
        });
        if (!duplicate) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Ten brak został już niedawno dodany.',
        );
    }

    /** Produkt po ID musi istnieć; nieznane lub niepodane SKU zwraca null, pozwalając utworzyć brak ręczny. */
    private async ensureProductExists(input: { productId?: number | null; skuCode?: string }): Promise<ShortageProduct | null> {
        const { productId, skuCode } = input;

        if (productId) {
            const product = await shortagesRepository.findProductById(productId);
            if (product) return product;

            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono produktu.');
        }

        if (!skuCode) return null;

        return shortagesRepository.findProductBySkuCode(skuCode);
    }

    private ensureDefaultPrintClientIsConfigured(defaultPrintClientId: number | null): number {
        if (defaultPrintClientId) return defaultPrintClientId;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Automatyczne tworzenie zadań druku wymaga domyślnej drukarki działu.',
        );
    }

    private ensureManualShortageCanBeCreated(
        autoCreatePrintJobForShortage: boolean,
        product: ShortageProduct | null,
    ): void {
        if (!autoCreatePrintJobForShortage || product) return;

        throw new AppError(
            ErrorNames.VALIDATION_ERROR,
            422,
            'Nie można dodać ręcznego braku w dziale z włączonym automatycznym drukiem etykiet. Poproś administratora o zmianę konfiguracji działu.',
            true,
            { reason: 'manual_shortage_printing_enabled' },
        );
    }
}
