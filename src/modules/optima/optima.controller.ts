import type { NextFunction, Request, Response } from 'express';
import { pwpStockSchema } from './optima.schema.js';
import { OptimaService } from './optima.service.js';

const optimaService = new OptimaService();

export class OptimaController {
    async PWPAdd(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const input = pwpStockSchema.parse(req.body);
            res.json(await optimaService.PWPAdd(input, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async PWPSet(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const input = pwpStockSchema.parse(req.body);
            res.json(await optimaService.PWPSet(input, req.session.user!));
        } catch (error) {
            next(error);
        }
    }
}
