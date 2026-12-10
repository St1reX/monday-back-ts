import type { NextFunction, Request, Response } from 'express';
import { ZipArchive } from 'archiver';
import path from 'node:path';
import { deleteUploadedFile, deleteUploadedFiles, toUploadedFile } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';
import {
    createWarehouseOrderSchema,
    mergeWarehouseOrdersSchema,
    addWarehouseOrderItemSchema,
    getWarehouseOrdersQuerySchema,
    finishWarehouseCollectionSchema,
    markWarehouseOrderReadyForTransportSchema,
    startWarehouseCollectionSchema,
    warehouseOrderIdSchema,
    warehouseOrderImportFormDataSchema,
} from '../schemas/warehouseOrders.schema.js';
import { WarehouseOrdersService } from '../services/warehouseOrders.service.js';
import type { FinishWarehouseCollectionResponse, WarehouseOrderResponse, WarehouseOrderMergeResponse } from '../types/responses/warehouseOrders.response.types.js';
import type { WarehouseOrderFilesUploadResponse } from '../types/responses/warehouseOrderFiles.response.types.js';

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
            const order = await warehouseOrdersService.createOrder(input, req.session.user);

            res.status(201).json(order);
        } catch (error) {
            next(error);
        }
    }

    async mergeOrders(
        req: Request,
        res: Response<WarehouseOrderMergeResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const input = mergeWarehouseOrdersSchema.parse(req.body);
            const order = await warehouseOrdersService.mergeOrders(
                params.id,
                input,
                req.session.user,
                req.header('x-client-id') || undefined,
            );
            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async addItem(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const input = addWarehouseOrderItemSchema.parse(req.body);
            const order = await warehouseOrdersService.addItem(
                params.id,
                input,
                req.session.user,
                req.header('x-client-id') || undefined,
            );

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
                req.session.user,
            );

            res.status(201).json(order);
        } catch (error) {
            next(error);
        } finally {
            await deleteUploadedFile(req.file);
        }
    }

    async sendToCollection(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const order = await warehouseOrdersService.sendToCollection(params.id, req.session.user);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async startCollection(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const input = startWarehouseCollectionSchema.parse(req.body);
            const order = await warehouseOrdersService.startCollection(params.id, input, req.session.user);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async finishCollection(
        req: Request,
        res: Response<FinishWarehouseCollectionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const input = finishWarehouseCollectionSchema.parse({
                ...req.body,
                force: req.path.endsWith('/force'),
            });
            const order = await warehouseOrdersService.finishCollection(
                params.id,
                input,
                req.session.user,
                req.header('x-client-id') || undefined,
            );

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async markReadyForTransport(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const input = markWarehouseOrderReadyForTransportSchema.parse(req.body ?? {});
            const order = await warehouseOrdersService.markReadyForTransport(params.id, input, req.session.user);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async ship(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const order = await warehouseOrdersService.ship(
                params.id,
                req.session.user,
                req.header('x-client-id') || undefined,
            );

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async deleteOrder(
        req: Request,
        res: Response<void>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            await warehouseOrdersService.deleteOrder(params.id, req.session.user);
            res.status(204).send();
        } catch (error) {
            next(error);
        }
    }
}
