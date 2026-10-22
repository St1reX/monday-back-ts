import type { NextFunction, Request, Response } from 'express';
import { ZipArchive } from 'archiver';
import {
    deleteUploadedFile,
    toUploadedFile,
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
    async downloadFilesArchive(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const archiveInfo = await productFilesService.getFilesArchive(params.id, req.session.user!);
            if (!archiveInfo) {
                res.sendStatus(204);
                return;
            }

            const archive = new ZipArchive({ zlib: { level: 9 } });
            archive.on('error', next);
            res.attachment(archiveInfo.archiveName);
            archive.pipe(res);

            archiveInfo.files.forEach((file) => {
                archive.file(file.filePath, { name: file.archiveName });
            });

            await archive.finalize();
        } catch (error) {
            next(error);
        }
    }

    async setProductImage(
        req: Request,
        res: Response<ProductResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const uploadedFile = req.file ? toUploadedFile(req.file) : null;
            const product = await productFilesService.setProductImage(params.id, uploadedFile, req.session.user!);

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
