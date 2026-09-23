import type { NextFunction, Request, Response } from 'express';
import {
    addLocationSchema,
    locationIdSchema,
    patchLocationSchema,
} from './schemas/locations.schema.js';
import { LocationsService } from './locations.service.js';
import type {
    DeleteLocationResponse,
    LocationResponse,
} from './types/responses/locations.response.types.js';

const locationsService = new LocationsService();

export class LocationsController {
    async getWarehouses(_req: Request, res: Response<LocationResponse[]>, next: NextFunction): Promise<void> {
        try {
            const warehouses = await locationsService.getWarehouses();

            res.json(warehouses);
        } catch (error) {
            next(error);
        }
    }

    async getWarehouse(req: Request, res: Response<LocationResponse>, next: NextFunction): Promise<void> {
        try {
            const params = locationIdSchema.parse(req.params);
            const warehouse = await locationsService.getWarehouse(params.id);

            res.json(warehouse);
        } catch (error) {
            next(error);
        }
    }

    async addWarehouse(req: Request, res: Response<LocationResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addLocationSchema.parse(req.body);
            const warehouse = await locationsService.addWarehouse(input);

            res.status(201).json(warehouse);
        } catch (error) {
            next(error);
        }
    }

    async patchWarehouse(req: Request, res: Response<LocationResponse>, next: NextFunction): Promise<void> {
        try {
            const params = locationIdSchema.parse(req.params);
            const input = patchLocationSchema.parse(req.body);
            const warehouse = await locationsService.patchWarehouse(params.id, input);

            res.json(warehouse);
        } catch (error) {
            next(error);
        }
    }

    async deleteWarehouse(req: Request, res: Response<DeleteLocationResponse>, next: NextFunction): Promise<void> {
        try {
            const params = locationIdSchema.parse(req.params);

            await locationsService.deleteWarehouse(params.id);

            res.json({ message: 'Warehouse successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async getProductionSites(_req: Request, res: Response<LocationResponse[]>, next: NextFunction): Promise<void> {
        try {
            const productionSites = await locationsService.getProductionSites();

            res.json(productionSites);
        } catch (error) {
            next(error);
        }
    }

    async getProductionSite(req: Request, res: Response<LocationResponse>, next: NextFunction): Promise<void> {
        try {
            const params = locationIdSchema.parse(req.params);
            const productionSite = await locationsService.getProductionSite(params.id);

            res.json(productionSite);
        } catch (error) {
            next(error);
        }
    }

    async addProductionSite(req: Request, res: Response<LocationResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addLocationSchema.parse(req.body);
            const productionSite = await locationsService.addProductionSite(input);

            res.status(201).json(productionSite);
        } catch (error) {
            next(error);
        }
    }

    async patchProductionSite(req: Request, res: Response<LocationResponse>, next: NextFunction): Promise<void> {
        try {
            const params = locationIdSchema.parse(req.params);
            const input = patchLocationSchema.parse(req.body);
            const productionSite = await locationsService.patchProductionSite(params.id, input);

            res.json(productionSite);
        } catch (error) {
            next(error);
        }
    }

    async deleteProductionSite(req: Request, res: Response<DeleteLocationResponse>, next: NextFunction): Promise<void> {
        try {
            const params = locationIdSchema.parse(req.params);

            await locationsService.deleteProductionSite(params.id);

            res.json({ message: 'Production site successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
