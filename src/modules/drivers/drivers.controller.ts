import type { NextFunction, Request, Response } from 'express';
import {
    addDriverTriggerSchema,
    driverTriggerIdSchema,
    getDriverTriggersQuerySchema,
    patchDriverTriggerSchema,
} from './schemas/driverTriggers.schema.js';
import { DriversService } from './drivers.service.js';
import type {
    DeleteDriverTriggerResponse,
    DriverTriggerResponse,
} from './types/responses/driverTriggers.response.types.js';

const driversService = new DriversService();

export class DriversController {
    async getTriggers(req: Request, res: Response<DriverTriggerResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getDriverTriggersQuerySchema.parse(req.query);
            res.json(await driversService.getTriggers(query));
        } catch (error) {
            next(error);
        }
    }

    async getTrigger(req: Request, res: Response<DriverTriggerResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTriggerIdSchema.parse(req.params);
            res.json(await driversService.getTrigger(id));
        } catch (error) {
            next(error);
        }
    }

    async addTrigger(req: Request, res: Response<DriverTriggerResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addDriverTriggerSchema.parse(req.body);
            res.status(201).json(await driversService.addTrigger(input));
        } catch (error) {
            next(error);
        }
    }

    async patchTrigger(req: Request, res: Response<DriverTriggerResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTriggerIdSchema.parse(req.params);
            const input = patchDriverTriggerSchema.parse(req.body);
            res.json(await driversService.patchTrigger(id, input));
        } catch (error) {
            next(error);
        }
    }

    async deleteTrigger(req: Request, res: Response<DeleteDriverTriggerResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTriggerIdSchema.parse(req.params);
            await driversService.deleteTrigger(id);
            res.json({ message: 'Trigger został dezaktywowany.' });
        } catch (error) {
            next(error);
        }
    }
}
