import type { NextFunction, Request, Response } from 'express';
import type { StatusResponse } from '../statuses/types/statuses.response.types.js';
import {
    createShortageSchema,
    getShortagesQuerySchema,
    moveShortageDepartmentSchema,
    patchShortageSchema,
    patchShortageStatusSchema,
    shortageIdSchema,
} from './schemas/shortages.schema.js';
import { ShortagesService } from './shortages.service.js';
import type { ShortageResponse } from './types/shortages.response.types.js';

const shortagesService = new ShortagesService();

export class ShortagesController {
    async getShortages(
        req: Request,
        res: Response<ShortageResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = getShortagesQuerySchema.parse(req.query);
            const shortages = await shortagesService.getShortages(query);

            res.json(shortages);
        } catch (error) {
            next(error);
        }
    }

    async getShortage(
        req: Request,
        res: Response<ShortageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = shortageIdSchema.parse(req.params);
            const shortage = await shortagesService.getShortage(params.id);

            res.json(shortage);
        } catch (error) {
            next(error);
        }
    }

    async getStatuses(
        _req: Request,
        res: Response<StatusResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const statuses = await shortagesService.getStatuses();

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async createShortage(
        req: Request,
        res: Response<ShortageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = createShortageSchema.parse(req.body);
            const shortage = await shortagesService.createShortage(input, req.session.user ?? null);

            res.status(201).json(shortage);
        } catch (error) {
            next(error);
        }
    }

    async patchShortage(
        req: Request,
        res: Response<ShortageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = shortageIdSchema.parse(req.params);
            const input = patchShortageSchema.parse(req.body);
            const shortage = await shortagesService.patchShortage(params.id, input, req.session.user ?? null);

            res.json(shortage);
        } catch (error) {
            next(error);
        }
    }

    async patchShortageStatus(
        req: Request,
        res: Response<ShortageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = shortageIdSchema.parse(req.params);
            const input = patchShortageStatusSchema.parse(req.body);
            const shortage = await shortagesService.patchShortageStatus(params.id, input, req.session.user ?? null);

            res.json(shortage);
        } catch (error) {
            next(error);
        }
    }

    async moveShortageDepartment(
        req: Request,
        res: Response<ShortageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = shortageIdSchema.parse(req.params);
            const input = moveShortageDepartmentSchema.parse(req.body);
            const shortage = await shortagesService.moveShortageDepartment(params.id, input, req.session.user ?? null);

            res.json(shortage);
        } catch (error) {
            next(error);
        }
    }

    async archiveShortage(
        req: Request,
        res: Response<ShortageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = shortageIdSchema.parse(req.params);
            const shortage = await shortagesService.archiveShortage(params.id, req.session.user ?? null);

            res.json(shortage);
        } catch (error) {
            next(error);
        }
    }
}
