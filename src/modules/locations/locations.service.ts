import type { ProductionSite, Warehouse } from '@prisma/client';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { toLocationResponse } from './mappers/location.mapper.js';
import { LocationsRepository } from './repository/locations.repository.js';
import type {
    AddLocationRequest,
    PatchLocationRequest,
} from './types/requests/locations.request.types.js';
import type { LocationResponse } from './types/responses/locations.response.types.js';

const locationsRepository = new LocationsRepository();

type LocationPositionData = {
    street: string | null | undefined;
    buildingNumber: string | null | undefined;
    city: string | null | undefined;
    postalCode: string | null | undefined;
    latitude: number | null | undefined;
    longitude: number | null | undefined;
};

export class LocationsService {
    async getWarehouses(): Promise<LocationResponse[]> {
        const warehouses = await locationsRepository.findWarehouses();

        return warehouses.map(toLocationResponse);
    }

    async getWarehouse(id: number): Promise<LocationResponse> {
        const warehouse = await this.ensureWarehouseExists(id);

        return toLocationResponse(warehouse);
    }

    async addWarehouse(input: AddLocationRequest): Promise<LocationResponse> {
        await this.ensureWarehouseSlugIsAvailable(input.slug);

        const warehouse = await locationsRepository.createWarehouse(input);

        return toLocationResponse(warehouse);
    }

    async patchWarehouse(id: number, input: PatchLocationRequest): Promise<LocationResponse> {
        const currentWarehouse = await this.ensureWarehouseExists(id);
        this.ensurePatchInput(input, 'magazynu');
        this.ensureLocationPositionIsProvided({ ...currentWarehouse, ...input });

        if (input.slug && input.slug !== currentWarehouse.slug) {
            await this.ensureWarehouseSlugIsAvailable(input.slug);
        }

        const warehouse = await locationsRepository.updateWarehouse(id, input);

        return toLocationResponse(warehouse);
    }

    async deleteWarehouse(id: number): Promise<void> {
        await this.ensureWarehouseExists(id);
        const printClientsCount = await locationsRepository.countWarehousePrintClients(id);

        if (printClientsCount > 0) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Nie można usunąć magazynu przypisanego do klienta druku.',
            );
        }

        await locationsRepository.deleteWarehouse(id);
    }

    async getProductionSites(): Promise<LocationResponse[]> {
        const productionSites = await locationsRepository.findProductionSites();

        return productionSites.map(toLocationResponse);
    }

    async getProductionSite(id: number): Promise<LocationResponse> {
        const productionSite = await this.ensureProductionSiteExists(id);

        return toLocationResponse(productionSite);
    }

    async addProductionSite(input: AddLocationRequest): Promise<LocationResponse> {
        await this.ensureProductionSiteSlugIsAvailable(input.slug);

        const productionSite = await locationsRepository.createProductionSite(input);

        return toLocationResponse(productionSite);
    }

    async patchProductionSite(id: number, input: PatchLocationRequest): Promise<LocationResponse> {
        const currentProductionSite = await this.ensureProductionSiteExists(id);
        this.ensurePatchInput(input, 'zakładu produkcyjnego');
        this.ensureLocationPositionIsProvided({ ...currentProductionSite, ...input });

        if (input.slug && input.slug !== currentProductionSite.slug) {
            await this.ensureProductionSiteSlugIsAvailable(input.slug);
        }

        const productionSite = await locationsRepository.updateProductionSite(id, input);

        return toLocationResponse(productionSite);
    }

    async deleteProductionSite(id: number): Promise<void> {
        await this.ensureProductionSiteExists(id);
        await locationsRepository.deleteProductionSite(id);
    }

    private ensurePatchInput(input: PatchLocationRequest, locationName: string): void {
        if (Object.keys(input).length > 0) return;

        throw new AppError(
            ErrorNames.VALIDATION_ERROR,
            422,
            `Nie podano danych do aktualizacji ${locationName}.`,
        );
    }

    private ensureLocationPositionIsProvided(location: LocationPositionData): void {
        const hasLatitude = location.latitude !== null && location.latitude !== undefined;
        const hasLongitude = location.longitude !== null && location.longitude !== undefined;
        const hasCompleteAddress = Boolean(
            location.street && location.buildingNumber && location.city && location.postalCode,
        );

        if (hasLatitude !== hasLongitude) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Szerokość i długość geograficzna muszą być podane razem.',
            );
        }

        if ((hasLatitude && hasLongitude) || hasCompleteAddress) return;

        throw new AppError(
            ErrorNames.VALIDATION_ERROR,
            422,
            'Podaj kompletne dane adresowe albo obie współrzędne geograficzne.',
        );
    }

    private async ensureWarehouseExists(id: number): Promise<Warehouse> {
        const warehouse = await locationsRepository.findWarehouseById(id);
        if (warehouse) return warehouse;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Magazyn nie istnieje.',
        );
    }

    private async ensureWarehouseSlugIsAvailable(slug: string): Promise<void> {
        const warehouse = await locationsRepository.findWarehouseBySlug(slug);
        if (!warehouse) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Magazyn o takim slugu już istnieje.',
        );
    }

    private async ensureProductionSiteExists(id: number): Promise<ProductionSite> {
        const productionSite = await locationsRepository.findProductionSiteById(id);
        if (productionSite) return productionSite;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Zakład produkcyjny nie istnieje.',
        );
    }

    private async ensureProductionSiteSlugIsAvailable(slug: string): Promise<void> {
        const productionSite = await locationsRepository.findProductionSiteBySlug(slug);
        if (!productionSite) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Zakład produkcyjny o takim slugu już istnieje.',
        );
    }
}
