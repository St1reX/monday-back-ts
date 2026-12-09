import type { OrderContractor, OrderContractorCourier } from '@prisma/client';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import { AppError, ErrorNames } from '../../../errors/errors.js';
import { env } from '../../../config/env.js';
import {
    deleteUploadFileByPublicPath,
    getUploadDirectory,
    toUploadPublicPath,
    uploadsPublicPath,
    uploadsRootPath,
} from '../../../config/multer.js';
import { printJobStatusCodes } from '../../print-jobs/constants/printJobs.const.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { contractorCourierLabels, contractorCouriers } from '../../contractors/constants/contractorCouriers.const.js';
import {
    warehouseItemStatusCodes,
    warehousePackageStatusCodes,
    warehouseOrderStatusCodes,
    warehouseOrderUsesPackages,
} from '../../warehouse/constants/warehouse.const.js';
import { BaseLinkerClient } from '../../../infrastructure/integrations/baselinker/baselinker.client.js';
import { GlsClient } from '../../../infrastructure/integrations/gls/gls.client.js';
import { InpostClient } from '../../../infrastructure/integrations/inpost/inpost.client.js';
import {
    toWarehousePackageItemResponse,
    toWarehousePackageResponse,
} from '../mappers/package.mapper.js';
import {
    PackageRepository,
    type WarehousePackageWithDetails,
} from '../repository/package.repository.js';
import type {
    AddWarehousePackageItemRequest,
    CreateWarehousePackageRequest,
    FinishWarehousePackageRequest,
    GenerateWarehousePackageLabelRequest,
    PatchWarehousePackageRequest,
} from '../types/requests/package.request.types.js';
import type {
    DeleteWarehousePackageResponse,
    PrintWarehousePackageLabelResponse,
    WarehousePackageItemResponse,
    WarehousePackageResponse,
} from '../types/responses/package.response.types.js';

const packageRepository = new PackageRepository();
const glsClient = new GlsClient();
const inpostClient = new InpostClient();
const baseLinkerClient = new BaseLinkerClient();

export class PackageService {
    /** Po sprawdzeniu małego zamówienia zwraca aktywnych klientów druku przypisanych do dowolnego magazynu, według nazwy. */
    async getWarehousePrintClients(orderId: number): Promise<Array<{ id: number; name: string }>> {
        await this.ensureSmallOrderExists(orderId);

        return packageRepository.findActiveWarehousePrintClients();
    }

    /** Zwraca paczki małego zamówienia wraz z zawartością i nieprzypisanymi pozycjami, według kolejności i ID. */
    async getPackages(orderId: number): Promise<WarehousePackageResponse[]> {
        await this.ensureSmallOrderExists(orderId);
        const packages = await packageRepository.findPackages(orderId);

        return packages.map(toWarehousePackageResponse);
    }

    /** Zwraca paczkę z zawartością i dostępnymi pozycjami po sprawdzeniu jej przynależności do małego zamówienia. */
    async getPackage(orderId: number, packageId: number): Promise<WarehousePackageResponse> {
        await this.ensureSmallOrderExists(orderId);
        const warehousePackage = await this.ensurePackageExists(orderId, packageId);

        return toWarehousePackageResponse(warehousePackage);
    }

    /**
     * Tworzy niegotową paczkę małego zamówienia podczas zbierania lub produkcji braków.
     * Nazwa musi być unikalna w zamówieniu; jeśli jej nie podano, repozytorium nadaje kolejną wolną nazwę P.
     */
    async addPackage(
        orderId: number,
        input: CreateWarehousePackageRequest,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<WarehousePackageResponse> {
        const order = await this.ensurePhysicalPackageOrder(orderId);
        this.ensurePackageManagementAllowed(order.workflowStatus.code);
        if (input.weightKg != null) {
            const contractor = await this.ensureContractorExists(order.contractorId);
            this.ensurePackageWeightWithinLimit(input.weightKg, contractor);
        }
        const notReadyStatus = await this.ensurePackageStatusExists(warehousePackageStatusCodes.notReady);
        const warehousePackage = await packageRepository.createPackage({
            orderId,
            statusId: notReadyStatus.id,
            name: input.name,
            weightKg: input.weightKg ?? null,
        });

        if (!warehousePackage) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Paczka o takiej nazwie już istnieje.');
        }

        return toWarehousePackageResponse(warehousePackage);
    }

    /** Zmienia nazwę lub wagę paczki podczas zbierania lub produkcji braków, sprawdzając unikalność nazwy w zamówieniu. */
    async patchPackage(
        orderId: number,
        packageId: number,
        input: PatchWarehousePackageRequest,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<WarehousePackageResponse> {
        const order = await this.ensurePhysicalPackageOrder(orderId);
        this.ensurePackageManagementAllowed(order.workflowStatus.code);
        const warehousePackage = await this.ensurePackageExists(orderId, packageId);
        if (input.name) await this.ensurePackageNameAvailable(orderId, input.name, packageId);
        if (input.weightKg != null) {
            const contractor = await this.ensureContractorExists(order.contractorId);
            this.ensurePackageWeightWithinLimit(
                input.weightKg,
                contractor,
                warehousePackage.labelPath ? warehousePackage.labelProvider : null,
                warehousePackage.name,
            );
        }

        const updatedPackage = await packageRepository.updatePackage({
            packageId,
            name: input.name,
            weightKg: input.weightKg,
        });


        return toWarehousePackageResponse(updatedPackage);
    }

    /** Trwale usuwa pustą paczkę podczas zbierania lub produkcji braków, a po usunięciu rekordu usuwa jej plik etykiety. */
    async deletePackage(
        orderId: number,
        packageId: number,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<DeleteWarehousePackageResponse> {
        const order = await this.ensurePhysicalPackageOrder(orderId);
        this.ensurePackageManagementAllowed(order.workflowStatus.code);
        const warehousePackage = await this.ensurePackageExists(orderId, packageId);

        if (warehousePackage.items.length > 0) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Nie można usunąć paczki, która ma przypisane produkty.',
            );
        }

        await packageRepository.deletePackage(packageId);
        await deleteUploadFileByPublicPath(warehousePackage.labelPath);
        return { message: 'Paczka została usunięta.' };
    }

    /**
     * Dodaje nieprzypisaną pozycję tego zamówienia do paczki; podczas produkcji braków zmienia wyłącznie przypisanie.
     * Podczas zbierania oznacza ją jako zebraną i może scalić ilość z pasującą pozycją w paczce, zwracając jej rekord.
     */
    async addItemToPackage(
        orderId: number,
        packageId: number,
        input: AddWarehousePackageItemRequest,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<WarehousePackageItemResponse> {
        const order = await this.ensurePhysicalPackageOrder(orderId);
        this.ensurePackageManagementAllowed(order.workflowStatus.code);
        await this.ensurePackageExists(orderId, packageId);
        const warehouseItem = await this.ensureWarehouseItemExists(orderId, input.itemId);
        if (warehouseItem.packageId) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Pozycja jest już przypisana do paczki.');
        }
        if (order.workflowStatus.code === warehouseOrderStatusCodes.inProductionShortages) {
            const item = await packageRepository.assignItemToPackage(input.itemId, packageId);
            return toWarehousePackageItemResponse(item);
        }
        const collectedStatus = await this.ensureItemStatusExists(warehouseItemStatusCodes.collected);
        const item = await packageRepository.addItemToPackage({
            itemId: input.itemId,
            packageId,
            collectedStatusId: collectedStatus.id,
        });
        return toWarehousePackageItemResponse(item);
    }

    /**
     * Odpina pozycję od wskazanej paczki; podczas produkcji braków zachowuje status pozycji.
     * Podczas zbierania cofa status zebrania i może scalić ilość z pasującą niezebraną pozycją, zwracając jej rekord.
     */
    async removeItemFromPackage(
        orderId: number,
        packageId: number,
        itemId: number,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<WarehousePackageItemResponse> {
        const order = await this.ensurePhysicalPackageOrder(orderId);
        this.ensurePackageManagementAllowed(order.workflowStatus.code);
        await this.ensurePackageExists(orderId, packageId);
        const item = await this.ensureWarehouseItemExists(orderId, itemId);
        if (item.packageId !== packageId) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Ta pozycja nie jest przypisana do wskazanej paczki.',
            );
        }

        if (order.workflowStatus.code === warehouseOrderStatusCodes.inProductionShortages) {
            const updatedItem = await packageRepository.assignItemToPackage(itemId, null);
            return toWarehousePackageItemResponse(updatedItem);
        }
        const notCollectedStatus = await this.ensureItemStatusExists(warehouseItemStatusCodes.notCollected);
        const updatedItem = await packageRepository.removeItemFromPackage({
            itemId,
            notCollectedStatusId: notCollectedStatus.id,
        });


        return toWarehousePackageItemResponse(updatedItem);
    }

    /** Oznacza niepustą paczkę jako gotową i zapisuje przesłaną wagę podczas zbierania lub produkcji braków. */
    async finishPackage(
        orderId: number,
        packageId: number,
        input: FinishWarehousePackageRequest & Pick<GenerateWarehousePackageLabelRequest, 'provider'>,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<WarehousePackageResponse> {
        const order = await this.ensurePhysicalPackageOrder(orderId);
        this.ensurePackageManagementAllowed(order.workflowStatus.code);
        const warehousePackage = await this.ensurePackageExists(orderId, packageId);
        if (warehousePackage.items.length === 0) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Paczka nie ma przypisanych pozycji.');
        }

        const manualWeightKg = input.weightKg === undefined ? warehousePackage.weightKg : input.weightKg;
        const weightKg = manualWeightKg ?? warehousePackage.items.reduce(
            (sum, item) => sum + (item.product.weightKg ?? 0) * item.quantity,
            0,
        );
        const contractor = await this.ensureContractorExists(order.contractorId);
        this.ensurePackageWeightWithinLimit(
            weightKg,
            contractor,
            warehousePackage.labelPath ? warehousePackage.labelProvider : input.provider,
            warehousePackage.name,
        );

        const readyStatus = await this.ensurePackageStatusExists(warehousePackageStatusCodes.ready);
        const updatedPackage = await packageRepository.finishPackage({
            packageId,
            readyStatusId: readyStatus.id,
            weightKg: input.weightKg,
        });


        return toWarehousePackageResponse(updatedPackage);
    }

    /**
     * Tworzy etykietę przewozową paczki u wybranego przewoźnika i zapisuje jej metadane.
     *
     * Preconditions:
     *
     * - Paczka należy do małego zamówienia w etapie umożliwiającym pakowanie.
     *
     * - Kontrahent i dane wymagane przez GLS albo InPost są dostępne.
     *
     * Side effects:
     *
     * - Tworzy przesyłkę w zewnętrznym API, zapisuje plik etykiety oraz numer śledzenia.
     *
     * - Usuwa poprzedni plik etykiety po udanym zapisie nowego. Metoda nie emituje socketów.
     *
     * Touches:
     *
     * - Packages / Warehouse / Products / GLS / InPost / Uploads.
     *
     * Important:
     *
     * - Poprzednia etykieta jest usuwana dopiero po udanej odpowiedzi przewoźnika i zapisie nowej ścieżki.
     * - Dla InPost może wcześniej uzupełnić dane wysyłkowe produktów.
     */
    async generatePackageLabel(
        orderId: number,
        packageId: number,
        input: GenerateWarehousePackageLabelRequest & { packageWeightKg?: number },
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<WarehousePackageResponse> {
        const order = await this.ensurePhysicalPackageOrder(orderId);
        this.ensurePackageManagementAllowed(order.workflowStatus.code);
        let warehousePackage = await this.ensurePackageExists(orderId, packageId);
        const contractor = await this.ensureContractorExists(order.contractorId);
        const provider = input.provider || contractor.preferredCourier;
        if (provider !== contractorCouriers.gls && provider !== contractorCouriers.inpost) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Nieprawidłowy kurier paczki.');
        }

        if (provider === contractorCouriers.inpost) {
            await this.ensureInpostPackageProductsShippingData(
                warehousePackage,
                input.packageWeightKg !== undefined || Number(warehousePackage.weightKg) > 0,
            );
            warehousePackage = await this.ensurePackageExists(orderId, packageId);
        }

        const weightKg = input.packageWeightKg ?? warehousePackage.weightKg ?? warehousePackage.items.reduce(
            (sum, item) => sum + (item.product.weightKg ?? 0) * item.quantity,
            0,
        );
        this.ensurePackageWeightWithinLimit(weightKg, contractor, provider, warehousePackage.name);
        let labelBase64: string;
        let shipmentId: string | null = null;
        let trackingNumber: string | null = null;
        if (provider === contractorCouriers.gls) {
            const shipment = await glsClient.createShipment({
                receiver: {
                    name: contractor.name,
                    country: contractor.country,
                    postalCode: contractor.postalCode,
                    city: contractor.city,
                    street: contractor.street,
                    buildingNumber: contractor.buildingNumber,
                    phone: contractor.phone,
                    email: contractor.email,
                },
                reference: input.references || order.orderNumber,
                weightKg,
            });
            labelBase64 = shipment.labelBase64;
            shipmentId = shipment.shipmentId;
            trackingNumber = shipment.trackingNumber;
        } else {
            const shipment = await inpostClient.createShipment({
                orderNumber: order.orderNumber,
                package: { ...warehousePackage, weightKg },
                contractor,
                references: input.references,
            });
            labelBase64 = shipment.labelBase64;
            shipmentId = shipment.shipmentId;
            trackingNumber = shipment.trackingNumber;
        }

        const labelPath = await this.savePackageLabel(orderId, warehousePackage.name, labelBase64);
        const previousLabelPath = warehousePackage.labelPath;
        const updatedPackage = await packageRepository.updatePackageLabel({
            packageId,
            labelProvider: provider,
            shipmentId,
            trackingNumber,
            labelPath,
        });

        if (previousLabelPath && previousLabelPath !== labelPath) {
            await deleteUploadFileByPublicPath(previousLabelPath);
        }


        return toWarehousePackageResponse(updatedPackage);
    }

    /**
     * Tworzy oczekujące zadanie druku istniejącej etykiety paczki małego zamówienia dla aktywnego klienta magazynowego.
     * Sprawdza plik etykiety, a po utworzeniu zadania osobnym zapisem przypisuje jego ID do paczki.
     */
    async printPackageLabel(
        orderId: number,
        packageId: number,
        printClientId: number,
        user: AppUser | undefined,
    ): Promise<PrintWarehousePackageLabelResponse> {
        const order = await this.ensurePhysicalPackageOrder(orderId);
        const warehousePackage = await this.ensurePackageExists(orderId, packageId);

        if (!warehousePackage.labelPath) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Paczka nie ma wygenerowanej etykiety.');
        }

        await this.ensureUploadFileExists(warehousePackage.labelPath);
        const pendingStatus = await this.ensurePrintStatusExists(printJobStatusCodes.pending);
        const printClient = await packageRepository.findActiveWarehousePrintClient(printClientId);

        if (!printClient) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wybrany klient druku nie jest aktywnym klientem magazynu.');
        }

        const printJob = await packageRepository.createLabelPrintJob({
            order,
            warehousePackage,
            printClientId: printClient.id,
            pendingStatusId: pendingStatus.id,
        });
        const updatedPackage = await packageRepository.updatePackagePrintJob(packageId, printJob.id);


        return {
            package: toWarehousePackageResponse(updatedPackage),
            printJobId: printJob.id,
        };
    }

    /**
     * Zamyka paczkę, zapewnia etykietę i zleca jej wydruk jako jedną sekwencję biznesową.
     *
     * Preconditions:
     *
     * - Paczka ma co najmniej jedną pozycję i może być edytowana na obecnym etapie zamówienia.
     *
     * Side effects:
     *
     * - Kończy paczkę, opcjonalnie tworzy etykietę i tworzy zadanie wydruku.
     *
     * Important:
     *
     * - Istniejąca etykieta jest zachowywana; generator uruchamia się tylko, gdy paczka jeszcze jej nie ma.
     * - Waga jest sprawdzana przed zakończeniem paczki. Późniejszy błąd etykiety lub druku nie cofa zakończenia.
     */
    async finishPackageWithLabelPrint(
        orderId: number,
        packageId: number,
        input: FinishWarehousePackageRequest & GenerateWarehousePackageLabelRequest & { printClientId: number },
        user: AppUser | undefined,
    ): Promise<PrintWarehousePackageLabelResponse> {
        await this.finishPackage(orderId, packageId, input, user);

        const warehousePackage = await this.ensurePackageExists(orderId, packageId);
        if (!warehousePackage.labelPath) {
            await this.generatePackageLabel(orderId, packageId, input, user);
        }

        return this.printPackageLabel(orderId, packageId, input.printClientId, user);
    }

    /**
     * Uzupełnia etykiety wszystkich paczek małego zamówienia przed przekazaniem go do transportu.
     *
     * Preconditions:
     *
     * - Zestaw identyfikatorów wejściowych obejmuje wszystkie paczki zamówienia i nie zawiera obcych paczek.
     * - Wagi wszystkich przygotowywanych paczek mieszczą się w limitach przewoźników.
     *
     * - Każda paczka zawiera pozycje.
     *
     * Side effects:
     *
     * - Generuje tylko brakujące etykiety przewozowe.
     * - Zapisuje błędy poszczególnych paczek i kontynuuje przetwarzanie pozostałych; na końcu zgłasza zbiorczy błąd.
     *
     * Important:
     *
     * - Ręczna waga jest przekazywana do generatora brakującej etykiety; metoda nie zapisuje wag paczek.
     */
    async prepareMissingLabelsForTransport(
        orderId: number,
        packages: Array<{
            packageId: number;
            manualWeightKg: number;
            provider?: OrderContractorCourier;
            references?: string;
        }>,
        user: AppUser | undefined,
    ): Promise<void> {
        const order = await this.ensurePhysicalPackageOrder(orderId);
        const existingPackages = await packageRepository.findPackages(orderId);
        const existingPackagesById = new Map(existingPackages.map((warehousePackage) => [warehousePackage.id, warehousePackage]));
        const submittedPackageIds = new Set(packages.map(({ packageId }) => packageId));

        if (submittedPackageIds.size !== packages.length) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Podaj wagę każdej paczki tylko raz.');
        }

        if (
            packages.some(({ packageId }) => !existingPackagesById.has(packageId)) ||
            existingPackages.some((warehousePackage) =>
                warehousePackage.workflowStatus.code !== warehousePackageStatusCodes.ready &&
                !submittedPackageIds.has(warehousePackage.id),
            )
        ) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Podaj ręczną wagę każdej paczki, która nie jest gotowa.');
        }

        const pendingPackages = packages
            .map((input) => ({ input, warehousePackage: existingPackagesById.get(input.packageId)! }))
            .filter(({ warehousePackage }) => warehousePackage.workflowStatus.code !== warehousePackageStatusCodes.ready);
        if (!pendingPackages.length) return;

        const contractor = await this.ensureContractorExists(order.contractorId);
        for (const { input, warehousePackage } of pendingPackages) {
            const provider = warehousePackage.labelPath ? warehousePackage.labelProvider : input.provider;
            this.ensurePackageWeightWithinLimit(
                input.manualWeightKg,
                contractor,
                provider,
                warehousePackage.name,
            );
        }

        const failedPackageNames: string[] = [];

        for (const { input, warehousePackage } of pendingPackages) {
            try {
                if (!warehousePackage.items.length) {
                    throw new AppError(ErrorNames.CONFLICT, 409, `Paczka ${warehousePackage.name} nie ma przypisanych pozycji.`);
                }
                if (!warehousePackage.labelPath) {
                    await this.generatePackageLabel(orderId, input.packageId, {
                        ...input,
                        packageWeightKg: input.manualWeightKg,
                    }, user);
                }
            } catch (error) {
                failedPackageNames.push(warehousePackage.name);
                await packageRepository.replacePackageErrors(
                    warehousePackage.id,
                    [error instanceof Error ? error.message : 'Nie udało się wygenerować etykiety.'],
                );
            }
        }

        if (failedPackageNames.length) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                `Nie udało się wygenerować etykiet dla paczek: ${failedPackageNames.join(', ')}.`,
            );
        }
    }

    private async savePackageLabel(orderId: number, packageName: string, labelBase64: string): Promise<string> {
        const labelDirectory = getUploadDirectory('warehouse', 'orders', String(orderId), 'label');
        const labelFilename = `${packageName}-${Date.now()}-${randomUUID()}.pdf`;
        const labelPath = path.join(labelDirectory, labelFilename);

        await fs.mkdir(labelDirectory, { recursive: true });
        await fs.writeFile(labelPath, Buffer.from(labelBase64, 'base64'));

        return toUploadPublicPath(labelPath);
    }

    private async ensureSmallOrderExists(orderId: number) {
        const order = await packageRepository.findOrderById(orderId);

        if (!order) {
            throw new AppError(
                ErrorNames.RESOURCE_NOT_FOUND,
                404,
                'Nie znaleziono zamówienia magazynowego.',
            );
        }

        if (warehouseOrderUsesPackages(order.orderType)) return order;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paczki są dostępne tylko dla małych zamówień magazynowych.');
    }

    private async ensurePhysicalPackageOrder(orderId: number) {
        const order = await this.ensureSmallOrderExists(orderId);
        if (order.noContainers) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Paczka P01 jest zarządzana automatycznie w trybie bez paczek.');
        }
        return order;
    }

    private ensurePackageManagementAllowed(statusCode: string): void {
        if ([
            warehouseOrderStatusCodes.collecting,
            warehouseOrderStatusCodes.inProductionShortages,
        ].includes(statusCode as never)) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paczki można edytować wyłącznie podczas zbierania lub produkcji braków.');
    }

    private async ensurePackageExists(orderId: number, packageId: number) {
        const warehousePackage = await packageRepository.findPackageById(orderId, packageId);

        if (warehousePackage) return warehousePackage;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono paczki.');
    }

    private async ensureWarehouseItemExists(orderId: number, itemId: number) {
        const item = await packageRepository.findItemById(orderId, itemId);

        if (item) return item;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Nie znaleziono pozycji zamówienia magazynowego.',
        );
    }

    private async ensurePackageNameAvailable(orderId: number, name: string, packageId?: number): Promise<void> {
        const existingPackage = await packageRepository.findPackageByName(orderId, name);

        if (!existingPackage || existingPackage.id === packageId) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paczka o takiej nazwie już istnieje.');
    }

    private async ensurePackageStatusExists(code: string) {
        const status = await packageRepository.findPackageStatusByCode(code);

        if (status) return status;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, `Nie znaleziono statusu paczki ${code}.`);
    }

    private async ensureItemStatusExists(code: string) {
        const status = await packageRepository.findItemStatusByCode(code);

        if (status) return status;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, `Nie znaleziono statusu pozycji ${code}.`);
    }

    private async ensurePrintStatusExists(code: string) {
        const status = await packageRepository.findPrintJobStatusByCode(code);

        if (status) return status;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, `Nie znaleziono statusu wydruku ${code}.`);
    }

    private async ensureContractorExists(contractorId: number | null) {
        if (!contractorId) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Zamówienie nie ma przypisanego kontrahenta.');
        }

        const contractor = await packageRepository.findContractorById(contractorId);

        if (contractor) return contractor;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono kontrahenta dla zamówienia.');
    }

    private ensurePackageWeightWithinLimit(
        weightKg: number,
        contractor: Pick<OrderContractor, 'country' | 'preferredCourier'>,
        provider?: OrderContractorCourier | null,
        packageName?: string,
    ): void {
        const courier = provider ?? contractor.preferredCourier;
        const country = contractor.country.trim().toUpperCase();
        const limits = {
            gls: { pl: env.GLS_MAX_WEIGHT_KG_PL, international: env.GLS_MAX_WEIGHT_KG_INTERNATIONAL },
            inpost: { pl: env.INPOST_MAX_WEIGHT_KG_PL, international: env.INPOST_MAX_WEIGHT_KG_INTERNATIONAL },
        }[courier];
        const maxWeightKg = country === 'PL' ? limits.pl : limits.international;
        if (weightKg > maxWeightKg) {
            const parcel = packageName ? `paczki ${packageName}` : 'paczki';
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                `Maksymalna waga ${parcel} dla ${contractorCourierLabels[courier]} do kraju ${country} to ${String(maxWeightKg).replace('.', ',')} kg.`,
            );
        }
    }

    /**
     * Uzupełnia brakujące wymiary i, gdy nie podano wagi paczki, wagi produktów danymi z BaseLinkera.
     * Zapisuje dane produktów przed generowaniem etykiety; brak produktu w integracji lub wymaganej dodatniej wagi zgłasza jako błąd.
     */
    private async ensureInpostPackageProductsShippingData(
        warehousePackage: WarehousePackageWithDetails,
        hasManualPackageWeight: boolean,
    ): Promise<void> {
        const productsById = new Map(
            warehousePackage.items.map((item) => [item.product.id, item.product]),
        );

        for (const product of productsById.values()) {
            const hasDimensions = Number(product.lengthCm) > 0
                && Number(product.widthCm) > 0
                && Number(product.heightCm) > 0;
            const hasWeight = Number(product.weightKg) > 0;

            if (hasDimensions && (hasManualPackageWeight || hasWeight)) continue;

            const baseLinkerProduct = await baseLinkerClient.getProductDetailsBySku(product.skuCode);
            if (!baseLinkerProduct) {
                throw new AppError(
                    ErrorNames.CONFLICT,
                    409,
                    `BaseLinker nie zwrócił produktu dla SKU ${product.skuCode}.`,
                );
            }

            const lengthCm = Number(product.lengthCm) > 0 ? product.lengthCm! : baseLinkerProduct.lengthCm;
            const widthCm = Number(product.widthCm) > 0 ? product.widthCm! : baseLinkerProduct.widthCm;
            const heightCm = Number(product.heightCm) > 0 ? product.heightCm! : baseLinkerProduct.heightCm;
            const weightKg = hasWeight ? product.weightKg! : baseLinkerProduct.weightKg;

            if (!hasManualPackageWeight && (!Number.isFinite(weightKg) || weightKg <= 0)) {
                throw new AppError(
                    ErrorNames.CONFLICT,
                    409,
                    `Produkt ${product.skuCode} nie ma wagi w BaseLinkerze.`,
                );
            }

            await packageRepository.updateProductShippingData(product.id, {
                ...(Number.isFinite(lengthCm) && lengthCm > 0 ? { lengthCm } : {}),
                ...(Number.isFinite(widthCm) && widthCm > 0 ? { widthCm } : {}),
                ...(Number.isFinite(heightCm) && heightCm > 0 ? { heightCm } : {}),
                ...(!hasManualPackageWeight ? { weightKg } : {}),
            });
        }
    }

    private async ensureUploadFileExists(publicPath: string): Promise<void> {
        if (!publicPath.startsWith(`${uploadsPublicPath}/`)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nieprawidłowa ścieżka etykiety.');
        }

        const relativePath = publicPath.replace(`${uploadsPublicPath}/`, '');
        const filePath = path.resolve(uploadsRootPath, relativePath);
        const relativeTargetPath = path.relative(uploadsRootPath, filePath);

        if (relativeTargetPath.startsWith('..') || path.isAbsolute(relativeTargetPath)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nieprawidłowa ścieżka etykiety.');
        }

        await fs.access(filePath).catch(() => {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono pliku etykiety.');
        });
    }
}
