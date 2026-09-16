import type { NextFunction, Request, Response } from 'express';
import { ZipArchive } from 'archiver';
import path from 'node:path';
import { deleteUploadedFile, deleteUploadedFiles, toUploadedFile } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';
import {
    createWarehouseOrderSchema,
    getWarehouseOrdersQuerySchema,
    patchWarehouseOrderStatusSchema,
    warehouseOrderIdSchema,
    warehouseOrderImportFormDataSchema,
} from '../schemas/warehouseOrders.schema.js';
import { WarehouseOrdersService } from '../services/warehouseOrders.service.js';
import type { WarehouseOrderResponse } from '../types/warehouseOrders.response.types.js';
import type { WarehouseOrderFilesUploadResponse } from '../types/warehouseOrderFiles.response.types.js';

const warehouseOrdersService = new WarehouseOrdersService();

export class WarehouseOrdersController {
    async getOrders(
        req: Request,
        res: Response<WarehouseOrderResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = getWarehouseOrdersQuerySchema.parse(req.query);
            const orders = await warehouseOrdersService.getOrders(query);

            res.json(orders);
        } catch (error) {
            next(error);
        }
    }

    async getOrder(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const order = await warehouseOrdersService.getOrder(params.id);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async uploadOrderFiles(
        req: Request,
        res: Response<WarehouseOrderFilesUploadResponse>,
        next: NextFunction,
    ): Promise<void> {
        const files = Array.isArray(req.files) ? req.files : [];

        try {
            if (!files.length) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz co najmniej jeden plik.');
            }

            const params = warehouseOrderIdSchema.parse(req.params);
            const result = await warehouseOrdersService.uploadOrderFiles(
                params.id,
                files.map(toUploadedFile),
            );

            res.status(201).json(result);
        } catch (error) {
            await deleteUploadedFiles(files);
            next(error);
        }
    }

    async downloadOrderFiles(
        req: Request,
        res: Response,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const archiveInfo = await warehouseOrdersService.getOrderFilesArchive(params.id);
            const archive = new ZipArchive({ zlib: { level: 9 } });

            archive.on('error', next);
            res.attachment(archiveInfo.archiveName);
            archive.pipe(res);

            for (const file of archiveInfo.files) {
                archive.file(path.join(archiveInfo.directory, file.fileName), { name: file.archiveName });
            }

            await archive.finalize();
        } catch (error) {
            next(error);
        }
    }

    async getOrderStatuses(
        _req: Request,
        res: Response<StatusResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const statuses = await warehouseOrdersService.getOrderStatuses();

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async getItemStatuses(
        _req: Request,
        res: Response<StatusResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const statuses = await warehouseOrdersService.getItemStatuses();

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async createOrder(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = createWarehouseOrderSchema.parse(req.body);
            const order = await warehouseOrdersService.createOrder(input, req.session.user ?? null);

            res.status(201).json(order);
        } catch (error) {
            next(error);
        }
    }

    async validateImport(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            if (!req.file) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz plik XLSX do importu.');
            }

            const input = warehouseOrderImportFormDataSchema.parse(req.body.import);
            const validation = await warehouseOrdersService.validateImport(input, req.file.path);

            res.json(validation);
        } catch (error) {
            next(error);
        } finally {
            await deleteUploadedFile(req.file);
        }
    }

    async createOrderFromImport(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            if (!req.file) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz plik XLSX do importu.');
            }

            const input = warehouseOrderImportFormDataSchema.parse(req.body.import);
            const order = await warehouseOrdersService.createOrderFromImport(
                input,
                req.file.path,
                req.session.user ?? null,
            );

            res.status(201).json(order);
        } catch (error) {
            next(error);
        } finally {
            await deleteUploadedFile(req.file);
        }
    }

    async patchOrderStatus(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const input = patchWarehouseOrderStatusSchema.parse(req.body);
            const order = await warehouseOrdersService.patchOrderStatus(params.id, input, req.session.user ?? null);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async archiveOrder(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const order = await warehouseOrdersService.archiveOrder(params.id, req.session.user ?? null);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async restoreOrder(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const order = await warehouseOrdersService.restoreOrder(params.id, req.session.user ?? null);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }
}
