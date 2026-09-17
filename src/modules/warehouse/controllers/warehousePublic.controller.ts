import type { NextFunction, Request, Response } from 'express';
import { publicWarehouseOrderParamsSchema } from '../schemas/warehousePublic.schema.js';
import { WarehousePublicService } from '../services/warehousePublic.service.js';
import type { PublicWarehouseOrderResponse } from '../types/responses/warehousePublic.response.types.js';

const warehousePublicService = new WarehousePublicService();

export class WarehousePublicController {
    async getOrder(
        req: Request,
        res: Response<PublicWarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = publicWarehouseOrderParamsSchema.parse(req.params);
            const order = await warehousePublicService.getOrder(params.publicToken);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }
}
