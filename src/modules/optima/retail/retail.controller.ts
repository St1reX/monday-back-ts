import type { NextFunction, Request, Response } from 'express';
import { retailStockQuerySchema } from './schemas/retail.schema.js';
import { RetailService } from './retail.service.js';

const retailService = new RetailService();

export class RetailController {
    async subtractStock(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const input = retailStockQuerySchema.parse(req.query);
            await retailService.subtractStock(input);
            res.status(204).end();
        } catch (error) {
            next(error);
        }
    }
}
