import type { NextFunction, Request, Response } from 'express';
import { createShippingLabelSchema } from '../schemas/shippingLabels.schema.js';
import { ShippingLabelsService } from '../services/shippingLabels.service.js';
import type { PrintJobResponse } from '../../print-jobs/types/responses/printJobs.response.types.js';

const shippingLabelsService = new ShippingLabelsService();

export class ShippingLabelsController {
    async createLabel(
        req: Request,
        res: Response<PrintJobResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = createShippingLabelSchema.parse(req.body);
            const printJob = await shippingLabelsService.createLabel(input);

            res.status(201).json(printJob);
        } catch (error) {
            next(error);
        }
    }
}
