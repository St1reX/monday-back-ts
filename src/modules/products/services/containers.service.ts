import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toContainerResponse } from '../mappers/product.mapper.js';
import { ProductsRepository } from '../repository/products.repository.js';
import type { CreateContainerRequest, PatchContainerRequest } from '../types/requests/containers.request.types.js';
import type { ContainerResponse } from '../types/responses/products.response.types.js';

const productsRepository = new ProductsRepository();

export class ContainersService {
    /** Zwraca jednostki pomocnicze z liczbą przypisanych produktów, uporządkowane według nazwy. */
    async getContainers(): Promise<ContainerResponse[]> {
        const containers = await productsRepository.findContainers();

        return containers.map(toContainerResponse);
    }

    /** Tworzy jednostkę pomocniczą po sprawdzeniu unikalności jej nazwy. */
    async createContainer(input: CreateContainerRequest): Promise<ContainerResponse> {
        await this.ensureContainerNameIsAvailable(input.name);

        const container = await productsRepository.createContainer(input.name);

        return toContainerResponse(container);
    }

    /** Zmienia nazwę istniejącej jednostki pomocniczej, odrzucając nazwę zajętą przez inną jednostkę. */
    async patchContainer(id: number, input: PatchContainerRequest): Promise<ContainerResponse> {
        const container = await this.ensureContainerExists(id);

        if (input.name !== container.name) {
            await this.ensureContainerNameIsAvailable(input.name);
        }

        const updatedContainer = await productsRepository.updateContainer(id, input.name);

        return toContainerResponse(updatedContainer);
    }

    /** Trwale usuwa jednostkę pomocniczą wraz z przypisaniami do produktów usuwanymi kaskadowo przez bazę. */
    async deleteContainer(id: number): Promise<void> {
        await this.ensureContainerExists(id);
        await productsRepository.deleteContainer(id);
    }

    private async ensureContainerExists(id: number) {
        const container = await productsRepository.findContainerById(id);
        if (container) return container;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Jednostka pomocnicza nie istnieje.');
    }

    private async ensureContainerNameIsAvailable(name: string): Promise<void> {
        const container = await productsRepository.findContainerByName(name);
        if (!container) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Jednostka pomocnicza o tej nazwie już istnieje.');
    }
}
