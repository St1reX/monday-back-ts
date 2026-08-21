import {
    deleteUploadFileByPublicPath,
    toUploadPublicPath,
} from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import {
    toProductDxfFileResponse,
    toProductManufacturingFileResponse,
    toProductResponse,
} from '../mappers/product.mapper.js';
import { ProductsRepository } from '../repository/products.repository.js';
import type { ProductFileResponse, ProductResponse } from '../types/products.response.types.js';

const productsRepository = new ProductsRepository();

export class ProductFilesService {
    async setProductImage(productId: number, file: Express.Multer.File | undefined): Promise<ProductResponse> {
        if (!file) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie przesłano zdjęcia produktu.',
            );
        }

        const currentProduct = await this.ensureProductExists(productId);
        await deleteUploadFileByPublicPath(currentProduct.imagePath);

        const imagePath = toUploadPublicPath(file.path);
        const product = await productsRepository.setProductImage(productId, imagePath);

        return toProductResponse(product);
    }

    async deleteProductImage(productId: number): Promise<ProductResponse> {
        const currentProduct = await this.ensureProductExists(productId);

        await deleteUploadFileByPublicPath(currentProduct.imagePath);

        const product = await productsRepository.clearProductImage(productId);

        return toProductResponse(product);
    }

    async addDxfFile(productId: number, file: Express.Multer.File | undefined): Promise<ProductFileResponse> {
        if (!file) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie przesłano pliku DXF.',
            );
        }

        await this.ensureProductExists(productId);

        const dxfFile = await productsRepository.createDxfFile({
            productId,
            filePath: toUploadPublicPath(file.path),
            originalName: file.originalname,
        });

        return toProductDxfFileResponse(dxfFile);
    }

    async getDxfFiles(productId: number): Promise<ProductFileResponse[]> {
        await this.ensureProductExists(productId);

        const files = await productsRepository.findDxfFiles(productId);

        return files.map(toProductDxfFileResponse);
    }

    async deleteDxfFile(productId: number, fileId: number): Promise<void> {
        await this.ensureProductExists(productId);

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

    async addManufacturingFile(
        productId: number,
        file: Express.Multer.File | undefined,
    ): Promise<ProductFileResponse> {
        if (!file) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie przesłano pliku wytwarzania.',
            );
        }

        await this.ensureProductExists(productId);

        const manufacturingFile = await productsRepository.createManufacturingFile({
            productId,
            filePath: toUploadPublicPath(file.path),
            originalName: file.originalname,
            mimeType: file.mimetype,
        });

        return toProductManufacturingFileResponse(manufacturingFile);
    }

    async getManufacturingFiles(productId: number): Promise<ProductFileResponse[]> {
        await this.ensureProductExists(productId);

        const files = await productsRepository.findManufacturingFiles(productId);

        return files.map(toProductManufacturingFileResponse);
    }

    async deleteManufacturingFile(productId: number, fileId: number): Promise<void> {
        await this.ensureProductExists(productId);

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
}
