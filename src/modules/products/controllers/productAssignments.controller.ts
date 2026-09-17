import type { NextFunction, Request, Response } from 'express';
import {
    productIdSchema,
    setProductAssignmentSchema,
} from '../schemas/products.schema.js';
import { ProductAssignmentsService } from '../services/productAssignments.service.js';
import type { ProductAssignmentResponse, ProductAssigneeResponse } from '../types/responses/products.response.types.js';

const productAssignmentsService = new ProductAssignmentsService();

export class ProductAssignmentsController {
    async getAssignees(
        _req: Request,
        res: Response<ProductAssigneeResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const assignees = await productAssignmentsService.getAssignees();

            res.json(assignees);
        } catch (error) {
            next(error);
        }
    }

    async getSkuAssignment(
        req: Request,
        res: Response<ProductAssignmentResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const assignment = await productAssignmentsService.getSkuAssignment(params.id);

            res.json(assignment);
        } catch (error) {
            next(error);
        }
    }

    async setSkuAssignment(
        req: Request,
        res: Response<ProductAssignmentResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const input = setProductAssignmentSchema.parse(req.body);
            const assignment = await productAssignmentsService.setSkuAssignment(
                params.id,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json(assignment);
        } catch (error) {
            next(error);
        }
    }
}
