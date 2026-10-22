import { deleteUploadFileByPublicPath } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { assertDepartmentAccess } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import type { AppUser } from '../../../types/appUser.types.js';
import {
    toProductFileResponse,
    toProductProductionElementResponse,
    toProductResponse,
} from '../mappers/product.mapper.js';
import { ProductsRepository } from '../repository/products.repository.js';
import { getProductionElementDxfFilename, moveProductUpload } from '../uploads/products.upload.js';
import type { UploadedFile } from '../../../types/upload.types.js';
import type {
    ProductFileResponse,
    ProductProductionElementResponse,
    ProductResponse,
} from '../types/responses/products.response.types.js';

const productsRepository = new ProductsRepository();

export class ProductFilesService {
    async setProductImage(productId: number, file: UploadedFile | null, user: AppUser): Promise<ProductResponse> {
        if (!file) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie przesłano zdjęcia produktu.',
            );
        }

        const currentProduct = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: currentProduct.department.slug,
            level: accessLevels.write,
        });
        const storedFile = await moveProductUpload(file, currentProduct.skuCode, 'photos');
        await deleteUploadFileByPublicPath(currentProduct.imagePath);
        const product = await productsRepository.setProductImage(productId, storedFile.filePath);
        return toProductResponse(product);
    }

    async deleteProductImage(productId: number, user: AppUser): Promise<ProductResponse> {
        const currentProduct = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: currentProduct.department.slug,
            level: accessLevels.write,
        });

        await deleteUploadFileByPublicPath(currentProduct.imagePath);

        const product = await productsRepository.clearProductImage(productId);

        return toProductResponse(product);
    }

    async addDxfFile(productId: number, file: UploadedFile | null, user: AppUser): Promise<ProductFileResponse> {
        if (!file) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie przesłano pliku DXF.',
            );
        }

        const product = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: product.department.slug,
            level: accessLevels.write,
        });

        const storedFile = await moveProductUpload(file, product.skuCode, 'dxfs');
        const dxfFile = await productsRepository.createDxfFile({ productId, filePath: storedFile.filePath, originalName: storedFile.originalName });
        return toProductFileResponse(dxfFile);
    }

    async getDxfFiles(productId: number, user: AppUser): Promise<ProductFileResponse[]> {
        const product = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: product.department.slug,
            level: accessLevels.read,
        });

        const files = await productsRepository.findDxfFiles(productId);

        return files.map(toProductFileResponse);
    }

    async deleteDxfFile(productId: number, fileId: number, user: AppUser): Promise<void> {
        const product = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: product.department.slug,
            level: accessLevels.write,
        });

        const dxfFile = await productsRepository.findDxfFileById(fileId);
        if (!dxfFile || dxfFile.productId !== productId) {
            throw new AppError(
                ErrorNames.RESOURCE_NOT_FOUND,
                404,
                'Plik DXF nie istnieje.',
            );
        }

        await productsRepository.deleteDxfFile(fileId);
        await deleteUploadFileByPublicPath(dxfFile.filePath);
    }

    async setProductionElementDxfFile(
        productId: number,
        elementId: number,
        file: UploadedFile | null,
        user: AppUser,
    ): Promise<ProductProductionElementResponse> {
        if (!file) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie przesłano pliku DXF elementu produkcyjnego.',
            );
        }

        const product = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: product.department.slug,
            level: accessLevels.write,
        });

        const element = await this.ensureProductionElementBelongsToProduct(elementId, productId);
        const storedFile = await moveProductUpload(file, product.skuCode, 'production-elements', getProductionElementDxfFilename(product.skuCode, element.name));
        const updatedElement = await productsRepository.setProductionElementDxfFile(
            element.id,
            storedFile.filePath,
            file.originalName || null,
        );

        await deleteUploadFileByPublicPath(element.dxfFilePath);

        return toProductProductionElementResponse(updatedElement);
    }

    async deleteProductionElementDxfFile(
        productId: number,
        elementId: number,
        user: AppUser,
    ): Promise<void> {
        const product = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: product.department.slug,
            level: accessLevels.write,
        });

        const element = await this.ensureProductionElementBelongsToProduct(elementId, productId);
        if (!element.dxfFilePath) {
            throw new AppError(
                ErrorNames.RESOURCE_NOT_FOUND,
                404,
                'Plik DXF elementu produkcyjnego nie istnieje.',
            );
        }

        await productsRepository.clearProductionElementDxfFile(element.id);
        await deleteUploadFileByPublicPath(element.dxfFilePath);
    }

    async addManufacturingFile(
        productId: number,
        file: UploadedFile | null,
        user: AppUser,
    ): Promise<ProductFileResponse> {
        if (!file) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie przesłano pliku wytwarzania.',
            );
        }

        const product = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: product.department.slug,
            level: accessLevels.write,
        });

        const storedFile = await moveProductUpload(file, product.skuCode, 'manufacturing-instructions');
        const manufacturingFile = await productsRepository.createManufacturingFile({ productId, filePath: storedFile.filePath, originalName: storedFile.originalName, mimeType: storedFile.mimeType });
        return toProductFileResponse(manufacturingFile);
    }

    async getManufacturingFiles(productId: number, user: AppUser): Promise<ProductFileResponse[]> {
        const product = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: product.department.slug,
            level: accessLevels.read,
        });

        const files = await productsRepository.findManufacturingFiles(productId);

        return files.map(toProductFileResponse);
    }

    async deleteManufacturingFile(productId: number, fileId: number, user: AppUser): Promise<void> {
        const product = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: product.department.slug,
            level: accessLevels.write,
        });

        const manufacturingFile = await productsRepository.findManufacturingFileById(fileId);
        if (!manufacturingFile || manufacturingFile.productId !== productId) {
            throw new AppError(
                ErrorNames.RESOURCE_NOT_FOUND,
                404,
                'Plik wytwarzania nie istnieje.',
            );
        }

        await productsRepository.deleteManufacturingFile(fileId);
        await deleteUploadFileByPublicPath(manufacturingFile.filePath);
    }

    private async ensureProductExists(id: number) {
        const product = await productsRepository.findProductById(id);
        if (product) return product;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Produkt nie istnieje.',
        );
    }

    private async ensureProductionElementBelongsToProduct(elementId: number, productId: number) {
        const element = await productsRepository.findProductionElementById(elementId);
        if (element?.productId === productId) return element;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Element produkcyjny nie istnieje.',
        );
    }
}
