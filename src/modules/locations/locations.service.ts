import type { ProductionSite, Warehouse } from '@prisma/client';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { GeoapifyClient } from '../../infrastructure/integrations/geoapify/geoapify.client.js';
import { toLocationResponse } from './mappers/location.mapper.js';
import { LocationsRepository } from './repository/locations.repository.js';
import type {
    AddLocationRequest,
    PatchLocationRequest,
} from './types/requests/locations.request.types.js';
import type { LocationResponse } from './types/responses/locations.response.types.js';

const locationsRepository = new LocationsRepository();
const geoapifyClient = new GeoapifyClient();

export class LocationsService {
    /** Zwraca magazyny uporządkowane według nazwy i ID. */
    async getWarehouses(): Promise<LocationResponse[]> {
        const warehouses = await locationsRepository.findWarehouses();

        return warehouses.map(toLocationResponse);
    }

    /** Zwraca magazyn; zgłasza błąd, jeśli wskazany rekord nie istnieje. */
    async getWarehouse(id: number): Promise<LocationResponse> {
        const warehouse = await this.ensureWarehouseExists(id);

        return toLocationResponse(warehouse);
    }

    /** Tworzy magazyn z unikalnym slugiem; dla pełnego adresu pobiera współrzędne z Geoapify przed zapisem. */
    async addWarehouse(input: AddLocationRequest): Promise<LocationResponse> {
        await this.ensureWarehouseSlugIsAvailable(input.slug);

        const warehouse = await locationsRepository.createWarehouse({
            ...input,
            ...await geoapifyClient.geocodeNewAddress(input),
        });

        return toLocationResponse(warehouse);
    }

    /** Aktualizuje magazyn, sprawdzając nowy slug; po zmianie na pełny adres pobiera współrzędne z Geoapify. */
    async patchWarehouse(id: number, input: PatchLocationRequest): Promise<LocationResponse> {
        const currentWarehouse = await this.ensureWarehouseExists(id);
        if (input.slug && input.slug !== currentWarehouse.slug) {
            await this.ensureWarehouseSlugIsAvailable(input.slug);
        }

        const warehouse = await locationsRepository.updateWarehouse(id, {
            ...input,
            ...await geoapifyClient.geocodeUpdatedAddress(currentWarehouse, {
                ...currentWarehouse,
                ...input,
            }),
        });

        return toLocationResponse(warehouse);
    }

    /** Trwale usuwa magazyn po sprawdzeniu, że nie ma przypisanych klientów druku, również nieaktywnych. */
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

    /** Zwraca zakłady produkcyjne uporządkowane według nazwy i ID. */
    async getProductionSites(): Promise<LocationResponse[]> {
        const productionSites = await locationsRepository.findProductionSites();

        return productionSites.map(toLocationResponse);
    }

    /** Zwraca zakład produkcyjny; zgłasza błąd, jeśli wskazany rekord nie istnieje. */
    async getProductionSite(id: number): Promise<LocationResponse> {
        const productionSite = await this.ensureProductionSiteExists(id);

        return toLocationResponse(productionSite);
    }

    /** Tworzy zakład z unikalnym slugiem; dla pełnego adresu pobiera współrzędne z Geoapify przed zapisem. */
    async addProductionSite(input: AddLocationRequest): Promise<LocationResponse> {
        await this.ensureProductionSiteSlugIsAvailable(input.slug);

        const productionSite = await locationsRepository.createProductionSite({
            ...input,
            ...await geoapifyClient.geocodeNewAddress(input),
        });

        return toLocationResponse(productionSite);
    }

    /** Aktualizuje zakład, sprawdzając nowy slug; po zmianie na pełny adres pobiera współrzędne z Geoapify. */
    async patchProductionSite(id: number, input: PatchLocationRequest): Promise<LocationResponse> {
        const currentProductionSite = await this.ensureProductionSiteExists(id);
        if (input.slug && input.slug !== currentProductionSite.slug) {
            await this.ensureProductionSiteSlugIsAvailable(input.slug);
        }

        const productionSite = await locationsRepository.updateProductionSite(id, {
            ...input,
            ...await geoapifyClient.geocodeUpdatedAddress(currentProductionSite, {
                ...currentProductionSite,
                ...input,
            }),
        });

        return toLocationResponse(productionSite);
    }

    /** Trwale usuwa zakład po sprawdzeniu, że nie ma przypisanych maszyn, również nieaktywnych. */
    async deleteProductionSite(id: number): Promise<void> {
        await this.ensureProductionSiteExists(id);
        const machinesCount = await locationsRepository.countProductionSiteMachines(id);
        if (machinesCount > 0) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można usunąć oddziału produkcji z przypisanymi maszynami.');
        }
        await locationsRepository.deleteProductionSite(id);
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
