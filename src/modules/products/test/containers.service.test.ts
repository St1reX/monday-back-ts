import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContainerWithProductCount, ProductsRepository } from '../repository/products.repository.js';
import { ContainersService } from '../services/containers.service.js';
import { testDate } from './products.fixtures.js';

const repository = vi.hoisted(() => ({
    findContainerById: vi.fn<ProductsRepository['findContainerById']>(),
    findContainerByName: vi.fn<ProductsRepository['findContainerByName']>(),
    createContainer: vi.fn<ProductsRepository['createContainer']>(),
    updateContainer: vi.fn<ProductsRepository['updateContainer']>(),
    deleteContainer: vi.fn<ProductsRepository['deleteContainer']>(),
}));
vi.mock('../repository/products.repository.js', () => ({
    ProductsRepository: class {
        findContainerById = repository.findContainerById;
        findContainerByName = repository.findContainerByName;
        createContainer = repository.createContainer;
        updateContainer = repository.updateContainer;
        deleteContainer = repository.deleteContainer;
    },
}));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new ContainersService();
const container: ContainerWithProductCount = {
    id: 1, name: 'Skrzynka', createdAt: testDate, updatedAt: testDate, _count: { products: 2 },
};

beforeEach(() => {
    vi.resetAllMocks();
    repository.findContainerById.mockResolvedValue(container);
    repository.findContainerByName.mockResolvedValue(null);
    repository.updateContainer.mockResolvedValue(container);
    repository.createContainer.mockResolvedValue(container);
});

describe('ContainersService', () => {
    it.each([
        { name: 'createContainer', run: () => service.createContainer({ name: 'Zajęta' }) },
        { name: 'patchContainer', run: () => service.patchContainer(1, { name: 'Zajęta' }) },
    ])('$name odrzuca zajętą nazwę bez zapisu', async ({ run }) => {
        repository.findContainerByName.mockResolvedValue({ ...container, id: 2, name: 'Zajęta' });

        await expect(run()).rejects.toMatchObject({ statusCode: 409 });
        expect(repository.createContainer).not.toHaveBeenCalled();
        expect(repository.updateContainer).not.toHaveBeenCalled();
    });

    it('pozwala utworzyć jednostkę o wolnej nazwie', async () => {
        await expect(service.createContainer({ name: 'Skrzynka' })).resolves.toMatchObject({ id: 1, productsCount: 2 });
        expect(repository.createContainer).toHaveBeenCalledExactlyOnceWith('Skrzynka');
    });

    it('nie zgłasza konfliktu, gdy nazwa edytowanej jednostki pozostaje bez zmian', async () => {
        await service.patchContainer(1, { name: 'Skrzynka' });

        expect(repository.findContainerByName).not.toHaveBeenCalled();
        expect(repository.updateContainer).toHaveBeenCalledExactlyOnceWith(1, 'Skrzynka');
    });

    it.each([
        { name: 'patchContainer', run: () => service.patchContainer(1, { name: 'Nowa' }) },
        { name: 'deleteContainer', run: () => service.deleteContainer(1) },
    ])('$name odrzuca nieistniejącą jednostkę', async ({ run }) => {
        repository.findContainerById.mockResolvedValue(null);

        await expect(run()).rejects.toMatchObject({ statusCode: 404 });
        expect(repository.updateContainer).not.toHaveBeenCalled();
        expect(repository.deleteContainer).not.toHaveBeenCalled();
    });
});
