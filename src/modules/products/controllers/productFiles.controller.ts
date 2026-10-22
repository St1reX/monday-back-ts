import type { NextFunction, Request, Response } from 'express';
import {
    deleteUploadedFile,
    toUploadedFile,
    toUploadPublicPath,
} from '../../../config/multer.js';
import {
    productFileIdSchema,
    productIdSchema,
    productionElementIdSchema,
} from '../schemas/products.schema.js';
import { ProductFilesService } from '../services/productFiles.service.js';
import type {
    DeleteProductFileResponse,
    ProductFileResponse,
    ProductProductionElementResponse,
    ProductResponse,
} from '../types/responses/products.response.types.js';

const productFilesService = new ProductFilesService();

export class ProductFilesController {
    async setProductImage(
        req: Request,
        res: Response<ProductResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const imagePath = req.file ? toUploadPublicPath(req.file.path) : null;
            const product = await productFilesService.setProductImage(params.id, imagePath, req.session.user!);

            res.json(product);
        } catch (error) {
            await deleteUploadedFile(req.file);
            next(error);
        }
    }

    async deleteProductImage(
        req: Request,
        res: Response<ProductResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const product = await productFilesService.deleteProductImage(params.id, req.session.user!);

            res.json(product);
        } catch (error) {
            next(error);
        }
    }

    async addDxfFile(
        req: Request,
        res: Response<ProductFileResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const uploadedFile = req.file ? toUploadedFile(req.file) : null;
            const file = await productFilesService.addDxfFile(params.id, uploadedFile, req.session.user!);

            res.status(201).json(file);
        } catch (error) {
            await deleteUploadedFile(req.file);
            next(error);
        }
    }

    async getDxfFiles(
        req: Request,
        res: Response<ProductFileResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const files = await productFilesService.getDxfFiles(params.id, req.session.user!);

            res.json(files);
        } catch (error) {
            next(error);
        }
    }

    async deleteDxfFile(
        req: Request,
        res: Response<DeleteProductFileResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.merge(productFileIdSchema).parse(req.params);

            await productFilesService.deleteDxfFile(params.id, params.fileId, req.session.user!);

            res.json({ message: 'Product DXF file successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async setProductionElementDxfFile(
        req: Request,
        res: Response<ProductProductionElementResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.merge(productionElementIdSchema).parse(req.params);
            const uploadedFile = req.file ? toUploadedFile(req.file) : null;
            const element = await productFilesService.setProductionElementDxfFile(
                params.id,
                params.elementId,
                uploadedFile,
                req.session.user!,
            );

            res.json(element);
        } catch (error) {
            await deleteUploadedFile(req.file);
            next(error);
        }
    }

    async deleteProductionElementDxfFile(
        req: Request,
        res: Response<DeleteProductFileResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.merge(productionElementIdSchema).parse(req.params);
            await productFilesService.deleteProductionElementDxfFile(
                params.id,
                params.elementId,
                req.session.user!,
            );

            res.json({ message: 'Product production element DXF file successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async addManufacturingFile(
        req: Request,
        res: Response<ProductFileResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const uploadedFile = req.file ? toUploadedFile(req.file) : null;
            const file = await productFilesService.addManufacturingFile(params.id, uploadedFile, req.session.user!);

            res.status(201).json(file);
        } catch (error) {
            await deleteUploadedFile(req.file);
            next(error);
        }
    }

    async getManufacturingFiles(
        req: Request,
        res: Response<ProductFileResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const files = await productFilesService.getManufacturingFiles(params.id, req.session.user!);

            res.json(files);
        } catch (error) {
            next(error);
        }
    }

    async deleteManufacturingFile(
        req: Request,
        res: Response<DeleteProductFileResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.merge(productFileIdSchema).parse(req.params);

            await productFilesService.deleteManufacturingFile(params.id, params.fileId, req.session.user!);

            res.json({ message: 'Product manufacturing file successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
