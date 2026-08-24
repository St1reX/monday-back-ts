import type { NextFunction, Request, Response } from 'express';
import {
    addWarehousePackageItemSchema,
    createWarehousePackageSchema,
    finishWarehousePackageSchema,
    generateWarehousePackageLabelSchema,
    patchWarehousePackageSchema,
    warehouseOrderPackagesParamsSchema,
    warehousePackageItemParamsSchema,
    warehousePackageParamsSchema,
} from '../schemas/warehousePackages.schema.js';
import { WarehousePackagesService } from '../services/warehousePackages.service.js';
import type {
    DeleteWarehousePackageResponse,
    PrintWarehousePackageLabelResponse,
    WarehousePackageItemResponse,
    WarehousePackageResponse,
} from '../types/warehousePackages.response.types.js';

const warehousePackagesService = new WarehousePackagesService();

export class WarehousePackagesController {
    async getPackages(
        req: Request,
        res: Response<WarehousePackageResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderPackagesParamsSchema.parse(req.params);
            const packages = await warehousePackagesService.getPackages(params.id);

            res.json(packages);
        } catch (error) {
            next(error);
        }
    }

    async getPackage(
        req: Request,
        res: Response<WarehousePackageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehousePackageParamsSchema.parse(req.params);
            const warehousePackage = await warehousePackagesService.getPackage(params.id, params.packageId);

            res.json(warehousePackage);
        } catch (error) {
            next(error);
        }
    }

    async addPackage(
        req: Request,
        res: Response<WarehousePackageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderPackagesParamsSchema.parse(req.params);
            const input = createWarehousePackageSchema.parse(req.body);
            const warehousePackage = await warehousePackagesService.addPackage(params.id, input, req.session.user ?? null);

            res.status(201).json(warehousePackage);
        } catch (error) {
            next(error);
        }
    }

    async patchPackage(
        req: Request,
        res: Response<WarehousePackageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehousePackageParamsSchema.parse(req.params);
            const input = patchWarehousePackageSchema.parse(req.body);
            const warehousePackage = await warehousePackagesService.patchPackage(params.id, params.packageId, input, req.session.user ?? null);

            res.json(warehousePackage);
        } catch (error) {
            next(error);
        }
    }

    async deletePackage(
        req: Request,
        res: Response<DeleteWarehousePackageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehousePackageParamsSchema.parse(req.params);
            const result = await warehousePackagesService.deletePackage(params.id, params.packageId, req.session.user ?? null);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    async addItem(
        req: Request,
        res: Response<WarehousePackageItemResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehousePackageParamsSchema.parse(req.params);
            const input = addWarehousePackageItemSchema.parse(req.body);
            const item = await warehousePackagesService.addItemToPackage(params.id, params.packageId, input, req.session.user ?? null);

            res.json(item);
        } catch (error) {
            next(error);
        }
    }

    async removeItem(
        req: Request,
        res: Response<WarehousePackageItemResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehousePackageItemParamsSchema.parse(req.params);
            const item = await warehousePackagesService.removeItemFromPackage(params.id, params.packageId, params.itemId, req.session.user ?? null);

            res.json(item);
        } catch (error) {
            next(error);
        }
    }

    async finishPackage(
        req: Request,
        res: Response<WarehousePackageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehousePackageParamsSchema.parse(req.params);
            const input = finishWarehousePackageSchema.parse(req.body);
            const warehousePackage = await warehousePackagesService.finishPackage(params.id, params.packageId, input, req.session.user ?? null);

            res.json(warehousePackage);
        } catch (error) {
            next(error);
        }
    }

    async generateLabel(
        req: Request,
        res: Response<WarehousePackageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehousePackageParamsSchema.parse(req.params);
            const input = generateWarehousePackageLabelSchema.parse(req.body);
            const warehousePackage = await warehousePackagesService.generatePackageLabel(params.id, params.packageId, input, req.session.user ?? null);

            res.json(warehousePackage);
        } catch (error) {
            next(error);
        }
    }

    async printLabel(
        req: Request,
        res: Response<PrintWarehousePackageLabelResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehousePackageParamsSchema.parse(req.params);
            const result = await warehousePackagesService.printPackageLabel(params.id, params.packageId, req.session.user ?? null);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    async finishWithLabelPrint(
        req: Request,
        res: Response<PrintWarehousePackageLabelResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehousePackageParamsSchema.parse(req.params);
            const input = generateWarehousePackageLabelSchema.and(finishWarehousePackageSchema).parse(req.body);
            const result = await warehousePackagesService.finishPackageWithLabelPrint(params.id, params.packageId, input, req.session.user ?? null);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }
}
