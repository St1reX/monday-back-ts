import type { NextFunction, Request, Response } from 'express';
import {
    addDriverTriggerSchema,
    driverTriggerIdSchema,
    getDriverTriggersQuerySchema,
    patchDriverTriggerSchema,
} from '../schemas/driverTriggers.schema.js';
import { DriverTriggersService } from '../services/driverTriggers.service.js';
import type {
    DeleteDriverTriggerResponse,
    DriverTriggerResponse,
} from '../types/responses/driverTriggers.response.types.js';

const driverTriggersService = new DriverTriggersService();

export class DriverTriggersController {
    async getTriggers(req: Request, res: Response<DriverTriggerResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getDriverTriggersQuerySchema.parse(req.query);
            res.json(await driverTriggersService.getTriggers(query));
        } catch (error) {
            next(error);
        }
    }

    async getTrigger(req: Request, res: Response<DriverTriggerResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTriggerIdSchema.parse(req.params);
            res.json(await driverTriggersService.getTrigger(id));
        } catch (error) {
            next(error);
        }
    }

    async addTrigger(req: Request, res: Response<DriverTriggerResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addDriverTriggerSchema.parse(req.body);
            res.status(201).json(await driverTriggersService.addTrigger(input));
        } catch (error) {
            next(error);
        }
    }

    async patchTrigger(req: Request, res: Response<DriverTriggerResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTriggerIdSchema.parse(req.params);
            const input = patchDriverTriggerSchema.parse(req.body);
            res.json(await driverTriggersService.patchTrigger(id, input));
        } catch (error) {
            next(error);
        }
    }

    async deleteTrigger(req: Request, res: Response<DeleteDriverTriggerResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTriggerIdSchema.parse(req.params);
            await driverTriggersService.deleteTrigger(id);
            res.json({ message: 'Trigger został dezaktywowany.' });
        } catch (error) {
            next(error);
        }
    }
}
