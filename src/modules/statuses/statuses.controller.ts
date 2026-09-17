import type { NextFunction, Request, Response } from 'express';
import {
    addStatusSchema,
    getStatusesQuerySchema,
    patchStatusSchema,
    statusIdSchema,
} from './schemas/statuses.schema.js';
import { StatusesService } from './statuses.service.js';
import type { DeleteStatusResponse, StatusResponse } from './types/responses/statuses.response.types.js';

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

    async addStatus(req: Request, res: Response<StatusResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addStatusSchema.parse(req.body);
            const status = await statusesService.addStatus(input);

            res.status(201).json(status);
        } catch (error) {
            next(error);
        }
    }

    async patchStatus(req: Request, res: Response<StatusResponse>, next: NextFunction): Promise<void> {
        try {
            const params = statusIdSchema.parse(req.params);
            const input = patchStatusSchema.parse(req.body);
            const status = await statusesService.patchStatus(params.id, input);

            res.json(status);
        } catch (error) {
            next(error);
        }
    }

    async deleteStatus(req: Request, res: Response<DeleteStatusResponse>, next: NextFunction): Promise<void> {
        try {
            const params = statusIdSchema.parse(req.params);

            await statusesService.deleteStatus(params.id);

            res.json({ message: 'Status successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
