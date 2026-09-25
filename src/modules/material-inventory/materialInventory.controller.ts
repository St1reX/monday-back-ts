import type { NextFunction, Request, Response } from 'express';
import { deleteUploadedFile, toUploadedFile } from '../../config/multer.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import {
    addRollSchema,
    getRollsQuerySchema,
    installRollSchema,
    patchRollSchema,
    rollIdSchema,
} from './schemas/materialInventory.schema.js';
import { MaterialInventoryService } from './materialInventory.service.js';
import type { DeleteRollResponse, MaterialRollResponse } from './types/responses/materialInventory.response.types.js';

const materialInventoryService = new MaterialInventoryService();

export class MaterialInventoryController {
    async getRolls(
        req: Request,
        res: Response<MaterialRollResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = getRollsQuerySchema.parse(req.query);
            const rolls = await materialInventoryService.getRolls(query);

            res.json(rolls);
        } catch (error) {
            next(error);
        }
    }

    async addRoll(
        req: Request,
        res: Response<MaterialRollResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = addRollSchema.parse(req.body);
            const roll = await materialInventoryService.addRoll(input);

            res.status(201).json(roll);
        } catch (error) {
            next(error);
        }
    }

    async patchRoll(
        req: Request,
        res: Response<MaterialRollResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = rollIdSchema.parse(req.params);
            const input = patchRollSchema.parse(req.body);
            const roll = await materialInventoryService.patchRoll(params.id, input);

            res.json(roll);
        } catch (error) {
            next(error);
        }
    }

    async deleteRoll(
        req: Request,
        res: Response<DeleteRollResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = rollIdSchema.parse(req.params);

            await materialInventoryService.deleteRoll(params.id);

            res.json({ message: 'Roll successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async archiveRoll(
        req: Request,
        res: Response<MaterialRollResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = rollIdSchema.parse(req.params);
            const roll = await materialInventoryService.archiveRoll(params.id);

            res.json(roll);
        } catch (error) {
            next(error);
        }
    }

    async unarchiveRoll(
        req: Request,
        res: Response<MaterialRollResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = rollIdSchema.parse(req.params);
            const roll = await materialInventoryService.unarchiveRoll(params.id);

            res.json(roll);
        } catch (error) {
            next(error);
        }
    }

    async installRoll(
        req: Request,
        res: Response<MaterialRollResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = rollIdSchema.parse(req.params);
            const input = installRollSchema.parse(req.body);
            const roll = await materialInventoryService.installRoll(params.id, input);

            res.json(roll);
        } catch (error) {
            next(error);
        }
    }

    async uploadDocument(
        req: Request,
        res: Response<MaterialRollResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = rollIdSchema.parse(req.params);
            const document = req.file ? toUploadedFile(req.file) : null;

            if (!document) {
                throw new AppError(
                    ErrorNames.VALIDATION_ERROR,
                    422,
                    'Nie przesłano dokumentu wałka.',
                );
            }

            const roll = await materialInventoryService.uploadDocument(params.id, document);

            res.json(roll);
        } catch (error) {
            await deleteUploadedFile(req.file);
            next(error);
        }
    }

    async deleteDocument(
        req: Request,
        res: Response<MaterialRollResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = rollIdSchema.parse(req.params);
            const roll = await materialInventoryService.deleteDocument(params.id);

            res.json(roll);
        } catch (error) {
            next(error);
        }
    }
}
