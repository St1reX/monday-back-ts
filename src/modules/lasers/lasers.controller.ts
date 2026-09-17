import type { NextFunction, Request, Response } from 'express';
import {
    addLaserSchema,
    laserHistoryQuerySchema,
    laserIdSchema,
    patchLaserSchema,
} from './schemas/lasers.schema.js';
import { LasersService } from './lasers.service.js';
import type {
    DeleteLaserResponse,
    LaserQueueItemResponse,
    LaserResponse,
} from './types/responses/lasers.response.types.js';

const lasersService = new LasersService();

export class LasersController {
    async getLasers(_req: Request, res: Response<LaserResponse[]>, next: NextFunction): Promise<void> {
        try {
            const lasers = await lasersService.getLasers();

            res.json(lasers);
        } catch (error) {
            next(error);
        }
    }

    async getLaserOrders(req: Request, res: Response<LaserQueueItemResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = laserIdSchema.parse(req.params);
            const items = await lasersService.getLaserOrders(params.id);

            res.json(items);
        } catch (error) {
            next(error);
        }
    }

    async getLaserHistory(req: Request, res: Response<LaserQueueItemResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = laserIdSchema.parse(req.params);
            const query = laserHistoryQuerySchema.parse(req.query);
            const history = await lasersService.getLaserHistory(params.id, query.days);

            res.json(history);
        } catch (error) {
            next(error);
        }
    }

    async getLaser(req: Request, res: Response<LaserResponse>, next: NextFunction): Promise<void> {
        try {
            const params = laserIdSchema.parse(req.params);
            const laser = await lasersService.getLaser(params.id);

            res.json(laser);
        } catch (error) {
            next(error);
        }
    }

    async addLaser(req: Request, res: Response<LaserResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addLaserSchema.parse(req.body);
            const laser = await lasersService.addLaser(input);

            res.status(201).json(laser);
        } catch (error) {
            next(error);
        }
    }

    async patchLaser(req: Request, res: Response<LaserResponse>, next: NextFunction): Promise<void> {
        try {
            const params = laserIdSchema.parse(req.params);
            const input = patchLaserSchema.parse(req.body);
            const laser = await lasersService.patchLaser(params.id, input);

            res.json(laser);
        } catch (error) {
            next(error);
        }
    }

    async deleteLaser(req: Request, res: Response<DeleteLaserResponse>, next: NextFunction): Promise<void> {
        try {
            const params = laserIdSchema.parse(req.params);

            await lasersService.deleteLaser(params.id);

            res.json({ message: 'Laser successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
