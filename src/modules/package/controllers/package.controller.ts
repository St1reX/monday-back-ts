import type { NextFunction, Request, Response } from 'express';
import {
    addWarehousePackageItemSchema,
    createWarehousePackageSchema,
    finishWarehousePackageSchema,
    generateWarehousePackageLabelSchema,
    patchWarehousePackageSchema,
    printWarehousePackageLabelSchema,
    warehouseOrderPackagesParamsSchema,
    warehousePackageItemParamsSchema,
    warehousePackageParamsSchema,
} from '../schemas/package.schema.js';
import { PackageService } from '../services/package.service.js';
import type {
    DeleteWarehousePackageResponse,
    PrintWarehousePackageLabelResponse,
    WarehousePackageItemResponse,
    WarehousePackageResponse,
} from '../types/responses/package.response.types.js';

const packageService = new PackageService();

export class PackageController {
    async getWarehousePrintClients(
        req: Request,
        res: Response<Array<{ id: number; name: string }>>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderPackagesParamsSchema.parse(req.params);
            const clients = await packageService.getWarehousePrintClients(params.id);

            res.json(clients);
        } catch (error) {
            next(error);
        }
    }

    async getPackages(
        req: Request,
        res: Response<WarehousePackageResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderPackagesParamsSchema.parse(req.params);
            const packages = await packageService.getPackages(params.id);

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
            const warehousePackage = await packageService.getPackage(params.id, params.packageId);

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
            const warehousePackage = await packageService.addPackage(params.id, input, req.session.user, req.header('x-client-id'));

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
            const warehousePackage = await packageService.patchPackage(params.id, params.packageId, input, req.session.user, req.header('x-client-id'));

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
            const result = await packageService.deletePackage(params.id, params.packageId, req.session.user, req.header('x-client-id'));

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
            const item = await packageService.addItemToPackage(params.id, params.packageId, input, req.session.user, req.header('x-client-id'));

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
            const item = await packageService.removeItemFromPackage(params.id, params.packageId, params.itemId, req.session.user, req.header('x-client-id'));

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
            const warehousePackage = await packageService.finishPackage(params.id, params.packageId, input, req.session.user, req.header('x-client-id'));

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
            const warehousePackage = await packageService.generatePackageLabel(params.id, params.packageId, input, req.session.user, req.header('x-client-id'));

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
            const input = printWarehousePackageLabelSchema.parse(req.body);
            const result = await packageService.printPackageLabel(params.id, params.packageId, input.printClientId, req.session.user);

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
            const input = generateWarehousePackageLabelSchema.and(finishWarehousePackageSchema).and(printWarehousePackageLabelSchema).parse(req.body);
            const result = await packageService.finishPackageWithLabelPrint(params.id, params.packageId, input, req.session.user);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }
}
