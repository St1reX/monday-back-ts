import type { NextFunction, Request, Response } from 'express';
import { pwpStockSchema } from './schemas/pwp.schema.js';
import { PWPService } from './pwp.service.js';

const pwpService = new PWPService();

export class PWPController {
    async PWPAdd(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const input = pwpStockSchema.parse(req.body);
            res.status(202).json(await pwpService.PWPAdd(input, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async PWPSet(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const input = pwpStockSchema.parse(req.body);
            res.status(202).json(await pwpService.PWPSet(input, req.session.user!));
        } catch (error) {
            next(error);
        }
    }
}
