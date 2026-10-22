import type { NextFunction, Request, Response } from 'express';
import {
    getStatusesQuerySchema,
    patchStatusColorSchema,
    statusIdSchema,
} from './schemas/statuses.schema.js';
import { StatusesService } from './statuses.service.js';
import type { StatusResponse } from './types/responses/statuses.response.types.js';

const statusesService = new StatusesService();

export class StatusesController {
    async getStatuses(req: Request, res: Response<StatusResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getStatusesQuerySchema.parse(req.query);
            const statuses = await statusesService.getStatuses(query);

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async getStatus(req: Request, res: Response<StatusResponse>, next: NextFunction): Promise<void> {
        try {
            const params = statusIdSchema.parse(req.params);
            const status = await statusesService.getStatus(params.id);

            res.json(status);
        } catch (error) {
            next(error);
        }
    }

    async patchStatusColor(req: Request, res: Response<StatusResponse>, next: NextFunction): Promise<void> {
        try {
            const params = statusIdSchema.parse(req.params);
            const input = patchStatusColorSchema.parse(req.body);
            const status = await statusesService.patchStatusColor(params.id, input);

            res.json(status);
        } catch (error) {
            next(error);
        }
    }
}
