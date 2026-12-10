import type { NextFunction, Request, Response } from 'express';
import { listPwpQuerySchema, pwpOperationParamsSchema, pwpStockSchema } from './schemas/pwp.schema.js';
import { PWPService } from './pwp.service.js';

const pwpService = new PWPService();

export class PWPController {
    async listPwp(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const query = listPwpQuerySchema.parse(req.query);
            res.json(await pwpService.listPwp(query, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async getPwp(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { operationId } = pwpOperationParamsSchema.parse(req.params);
            res.json(await pwpService.getPwp(operationId, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async PWPAdd(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const input = pwpStockSchema.parse(req.body);
            res.status(202).json(await pwpService.PWPAdd(input, { user: req.session.user! }));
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
