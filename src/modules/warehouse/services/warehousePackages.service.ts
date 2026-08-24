import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { OrderContractor } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import {
    deleteUploadFileByPublicPath,
    getUploadDirectory,
    toUploadPublicPath,
    uploadsPublicPath,
    uploadsRootPath,
} from '../../../config/multer.js';
import { printJobStatusCodes } from '../../print-jobs/constants/printJobs.const.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { warehouseCouriers } from '../constants/warehouseCouriers.const.js';
import {
    warehouseItemStatusCodes,
    warehousePackageStatusCodes,
} from '../constants/warehouse.const.js';
import { GlsClient } from '../integrations/gls/gls.client.js';
import { InpostClient } from '../integrations/inpost/inpost.client.js';
import type { InpostShipmentRequest } from '../integrations/inpost/types/inpost.types.js';
import { toWarehousePackageItemResponse, toWarehousePackageResponse } from '../mappers/warehousePackage.mapper.js';
import {
    WarehousePackagesRepository,
    type WarehousePackageWithDetails,
} from '../repository/warehousePackages.repository.js';
import { broadcastWarehousePackageChanged, broadcastWarehousePackageLabelChanged } from '../sockets/warehousePackageSockets.js';
import type {
    AddWarehousePackageItemRequest,
    CreateWarehousePackageRequest,
    FinishWarehousePackageRequest,
    GenerateWarehousePackageLabelRequest,
    PatchWarehousePackageRequest,
} from '../types/warehousePackages.request.types.js';
import type {
    DeleteWarehousePackageResponse,
    PrintWarehousePackageLabelResponse,
    WarehousePackageItemResponse,
    WarehousePackageResponse,
} from '../types/warehousePackages.response.types.js';

const warehousePackagesRepository = new WarehousePackagesRepository();
const glsClient = new GlsClient();
const inpostClient = new InpostClient();

export class WarehousePackagesService {
    async getPackages(orderId: number): Promise<WarehousePackageResponse[]> {
        await this.ensureSmallOrderExists(orderId);
        const packages = await warehousePackagesRepository.findPackages(orderId);

        return packages.map(toWarehousePackageResponse);
    }

    async getPackage(orderId: number, packageId: number): Promise<WarehousePackageResponse> {
        const warehousePackage = await this.ensurePackageExists(orderId, packageId);

        return toWarehousePackageResponse(warehousePackage);
    }

    async addPackage(
        orderId: number,
        input: CreateWarehousePackageRequest,
        user: AppUser | null,
    ): Promise<WarehousePackageResponse> {
        await this.ensureSmallOrderExists(orderId);
        const nextPackage = await warehousePackagesRepository.findNextPackageData(orderId);
        const name = input.name || nextPackage.name;
        await this.ensurePackageNameAvailable(orderId, name);
        const notReadyStatus = await this.ensurePackageStatusExists(warehousePackageStatusCodes.notReady);
        const warehousePackage = await warehousePackagesRepository.createPackage({
            orderId,
            statusId: notReadyStatus.id,
            name,
            weightKg: input.weightKg ?? null,
            sortOrder: nextPackage.sortOrder,
        });

        broadcastWarehousePackageChanged(orderId, user?.id ?? null);

        return toWarehousePackageResponse(warehousePackage);
    }

    async patchPackage(
        orderId: number,
        packageId: number,
        input: PatchWarehousePackageRequest,
        user: AppUser | null,
    ): Promise<WarehousePackageResponse> {
        await this.ensurePackageExists(orderId, packageId);

        if (input.name) await this.ensurePackageNameAvailable(orderId, input.name, packageId);

        const warehousePackage = await warehousePackagesRepository.updatePackage({
            packageId,
            name: input.name,
            weightKg: input.weightKg,
        });

        broadcastWarehousePackageChanged(orderId, user?.id ?? null);

        return toWarehousePackageResponse(warehousePackage);
    }

    async deletePackage(
        orderId: number,
        packageId: number,
        user: AppUser | null,
    ): Promise<DeleteWarehousePackageResponse> {
        const warehousePackage = await this.ensurePackageExists(orderId, packageId);

        if (warehousePackage.items.length > 0) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Nie można usunąć paczki, która ma przypisane produkty.',
            );
        }

        await warehousePackagesRepository.deletePackage(packageId);
        await deleteUploadFileByPublicPath(warehousePackage.labelPath);
        broadcastWarehousePackageChanged(orderId, user?.id ?? null);

        return { message: 'Paczka została usunięta.' };
    }

    async addItemToPackage(
        orderId: number,
        packageId: number,
        input: AddWarehousePackageItemRequest,
        user: AppUser | null,
    ): Promise<WarehousePackageItemResponse> {
        await this.ensurePackageExists(orderId, packageId);
        await this.ensureWarehouseItemExists(orderId, input.itemId);
        const collectedStatus = await this.ensureItemStatusExists(warehouseItemStatusCodes.collected);
        const item = await warehousePackagesRepository.addItemToPackage({
            itemId: input.itemId,
            packageId,
            collectedStatusId: collectedStatus.id,
        });

        broadcastWarehousePackageChanged(orderId, user?.id ?? null);

        return toWarehousePackageItemResponse(item);
    }

    async removeItemFromPackage(
        orderId: number,
        packageId: number,
        itemId: number,
        user: AppUser | null,
    ): Promise<WarehousePackageItemResponse> {
        await this.ensurePackageExists(orderId, packageId);
        const item = await this.ensureWarehouseItemExists(orderId, itemId);

        if (item.packageId !== packageId) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Ta pozycja nie jest przypisana do wskazanej paczki.',
            );
        }

        const notCollectedStatus = await this.ensureItemStatusExists(warehouseItemStatusCodes.notCollected);
        const updatedItem = await warehousePackagesRepository.removeItemFromPackage({
            itemId,
            notCollectedStatusId: notCollectedStatus.id,
        });

        broadcastWarehousePackageChanged(orderId, user?.id ?? null);

        return toWarehousePackageItemResponse(updatedItem);
    }

    async finishPackage(
        orderId: number,
        packageId: number,
        input: FinishWarehousePackageRequest,
        user: AppUser | null,
    ): Promise<WarehousePackageResponse> {
        const warehousePackage = await this.ensurePackageExists(orderId, packageId);

        if (warehousePackage.items.length === 0) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Paczka nie ma przypisanych pozycji.');
        }

        const readyStatus = await this.ensurePackageStatusExists(warehousePackageStatusCodes.ready);
        const updatedPackage = await warehousePackagesRepository.finishPackage({
            packageId,
            readyStatusId: readyStatus.id,
            weightKg: input.weightKg,
        });

        broadcastWarehousePackageChanged(orderId, user?.id ?? null);

        return toWarehousePackageResponse(updatedPackage);
    }

    async generatePackageLabel(
        orderId: number,
        packageId: number,
        input: GenerateWarehousePackageLabelRequest,
        user: AppUser | null,
    ): Promise<WarehousePackageResponse> {
        const order = await this.ensureSmallOrderExists(orderId);
        const warehousePackage = await this.ensurePackageExists(orderId, packageId);
        const contractor = await this.ensureContractorExists(order.company);
        const provider = input.provider || contractor.preferredCourier;
        let labelBase64: string;
        let shipmentId: string | null = null;
        let trackingNumber: string | null = null;

        if (provider === warehouseCouriers.gls) {
            if (!input.glsRequestData) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Podaj dane przesyłki GLS.');
            }

            const sessionId = await glsClient.loginUser();
            try {
                const parcelId = await glsClient.insertPreparingBox(input.glsRequestData);
                labelBase64 = await glsClient.getConsignLabel(sessionId, parcelId);
                shipmentId = String(parcelId);
                trackingNumber = String(parcelId);
            } finally {
                await glsClient.logoutUser(sessionId);
            }
        } else if (provider === warehouseCouriers.inpost) {
            const shipment = await inpostClient.createShipment(
                input.inpostShipment || this.createInpostShipment(order, warehousePackage, contractor, input.references),
            );

            if (!shipment.id) {
                throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'InPost nie zwrócił ID przesyłki.');
            }

            labelBase64 = await inpostClient.getLabel(shipment.id, { format: 'pdf' });
            shipmentId = String(shipment.id);
            trackingNumber = shipment.tracking_number ? String(shipment.tracking_number) : null;
        } else {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Nieprawidłowy kurier paczki.');
        }

        const labelPath = await this.savePackageLabel(order.orderNumber, warehousePackage.name, labelBase64);
        const previousLabelPath = warehousePackage.labelPath;
        const updatedPackage = await warehousePackagesRepository.updatePackageLabel({
            packageId,
            labelProvider: provider,
            shipmentId,
            trackingNumber,
            labelPath,
        });

        if (previousLabelPath && previousLabelPath !== labelPath) {
            await deleteUploadFileByPublicPath(previousLabelPath);
        }

        broadcastWarehousePackageLabelChanged(orderId, user?.id ?? null);

        return toWarehousePackageResponse(updatedPackage);
    }

    async printPackageLabel(
        orderId: number,
        packageId: number,
        user: AppUser | null,
    ): Promise<PrintWarehousePackageLabelResponse> {
        const order = await this.ensureSmallOrderExists(orderId);
        const warehousePackage = await this.ensurePackageExists(orderId, packageId);

        if (!warehousePackage.labelPath) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Paczka nie ma wygenerowanej etykiety.');
        }

        await this.ensureUploadFileExists(warehousePackage.labelPath);
        const pendingStatus = await this.ensurePrintStatusExists(printJobStatusCodes.pending);
        const printDepartment = await warehousePackagesRepository.findWarehousePrintDepartment();

        if (!printDepartment) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Dział Magazyn Laskowa nie jest skonfigurowany.');
        }

        const printClient = await warehousePackagesRepository.findFirstActivePrintClient(printDepartment.id);

        if (!printClient) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Brak aktywnego klienta druku dla magazynu.');
        }

        const printJob = await warehousePackagesRepository.createLabelPrintJob({
            order,
            warehousePackage,
            departmentId: printDepartment.id,
            printClientId: printClient.id,
            pendingStatusId: pendingStatus.id,
        });
        const updatedPackage = await warehousePackagesRepository.updatePackagePrintJob(packageId, printJob.id);

        broadcastWarehousePackageLabelChanged(orderId, user?.id ?? null);

        return {
            package: toWarehousePackageResponse(updatedPackage),
            printJobId: printJob.id,
        };
    }

    async finishPackageWithLabelPrint(
        orderId: number,
        packageId: number,
        input: FinishWarehousePackageRequest & GenerateWarehousePackageLabelRequest,
        user: AppUser | null,
    ): Promise<PrintWarehousePackageLabelResponse> {
        await this.finishPackage(orderId, packageId, input, user);

        const warehousePackage = await this.ensurePackageExists(orderId, packageId);
        if (!warehousePackage.labelPath) {
            await this.generatePackageLabel(orderId, packageId, input, user);
        }

        return this.printPackageLabel(orderId, packageId, user);
    }

    private async ensureSmallOrderExists(orderId: number) {
        const order = await warehousePackagesRepository.findOrderById(orderId);

        if (!order) {
            throw new AppError(
                ErrorNames.RESOURCE_NOT_FOUND,
                404,
                'Nie znaleziono zamówienia magazynowego.',
            );
        }

        if (order.orderType === 'SMALL') return order;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paczki są dostępne tylko dla małych zamówień magazynowych.');
    }

    private async ensurePackageExists(orderId: number, packageId: number) {
        const warehousePackage = await warehousePackagesRepository.findPackageById(orderId, packageId);

        if (warehousePackage) return warehousePackage;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono paczki.');
    }

    private async ensureWarehouseItemExists(orderId: number, itemId: number) {
        const item = await warehousePackagesRepository.findItemById(orderId, itemId);

        if (item) return item;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Nie znaleziono pozycji zamówienia magazynowego.',
        );
    }

    private async ensurePackageNameAvailable(orderId: number, name: string, packageId?: number): Promise<void> {
        const existingPackage = await warehousePackagesRepository.findPackageByName(orderId, name);

        if (!existingPackage || existingPackage.id === packageId) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paczka o takiej nazwie już istnieje.');
    }

    private async ensurePackageStatusExists(code: string) {
        const status = await warehousePackagesRepository.findPackageStatusByCode(code);

        if (status) return status;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, `Nie znaleziono statusu paczki ${code}.`);
    }

    private async ensureItemStatusExists(code: string) {
        const status = await warehousePackagesRepository.findItemStatusByCode(code);

        if (status) return status;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, `Nie znaleziono statusu pozycji ${code}.`);
    }

    private async ensurePrintStatusExists(code: string) {
        const status = await warehousePackagesRepository.findPrintJobStatusByCode(code);

        if (status) return status;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, `Nie znaleziono statusu wydruku ${code}.`);
    }

    private async ensureContractorExists(company: string | null): Promise<OrderContractor> {
        if (!company) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Zamówienie nie ma przypisanego kontrahenta.');
        }

        const contractor = await warehousePackagesRepository.findContractorByName(company);

        if (contractor) return contractor;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono kontrahenta dla zamówienia.');
    }

    private createInpostShipment(
        order: { orderNumber: string },
        warehousePackage: WarehousePackageWithDetails,
        contractor: OrderContractor,
        references?: string,
    ): InpostShipmentRequest {
        const missingAddressFields = [
            ['phone', contractor.phone],
            ['street', contractor.street],
            ['buildingNumber', contractor.buildingNumber],
            ['city', contractor.city],
            ['postalCode', contractor.postalCode],
            ['country', contractor.country],
        ].filter(([, value]) => !String(value || '').trim());

        if (missingAddressFields.length > 0) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Kontrahent nie ma kompletnych danych dla InPost.');
        }

        const packageDimensions = warehousePackage.items.reduce(
            (dimensions, item) => ({
                lengthCm: Math.max(dimensions.lengthCm, item.product.lengthCm || 0),
                widthCm: Math.max(dimensions.widthCm, item.product.widthCm || 0),
                heightCm: Math.max(dimensions.heightCm, item.product.heightCm || 0),
            }),
            { lengthCm: 0, widthCm: 0, heightCm: 0 },
        );
        const productsWeightKg = warehousePackage.items.reduce(
            (sum, item) => sum + (item.product.weightKg || 0) * item.quantity,
            0,
        );
        const weightKg = warehousePackage.weightKg ?? productsWeightKg;

        if (!weightKg || !packageDimensions.lengthCm || !packageDimensions.widthCm || !packageDimensions.heightCm) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Paczka nie ma kompletnej wagi i wymiarów dla InPost.');
        }

        return {
            receiver: {
                company_name: contractor.name,
                email: contractor.email || undefined,
                phone: contractor.phone,
                address: {
                    street: contractor.street,
                    building_number: contractor.buildingNumber,
                    city: contractor.city,
                    post_code: contractor.postalCode,
                    country_code: contractor.country.toUpperCase(),
                },
            },
            parcels: [{
                id: warehousePackage.name,
                dimensions: {
                    length: String(Math.ceil(packageDimensions.lengthCm * 10)),
                    width: String(Math.ceil(packageDimensions.widthCm * 10)),
                    height: String(Math.ceil(packageDimensions.heightCm * 10)),
                    unit: 'mm',
                },
                weight: {
                    amount: String(Math.min(weightKg, 25)),
                    unit: 'kg',
                },
                is_non_standard: false,
            }],
            service: inpostClient.service,
            reference: references || order.orderNumber,
        };
    }

    private async savePackageLabel(orderNumber: string, packageName: string, labelBase64: string): Promise<string> {
        const labelDirectory = getUploadDirectory('warehouse', 'labels', orderNumber);
        const labelFilename = `${packageName}-${Date.now()}-${randomUUID()}.pdf`;
        const labelPath = path.join(labelDirectory, labelFilename);

        await fs.mkdir(labelDirectory, { recursive: true });
        await fs.writeFile(labelPath, Buffer.from(labelBase64, 'base64'));

        return toUploadPublicPath(labelPath);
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
