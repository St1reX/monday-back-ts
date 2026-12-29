import type { NextFunction, Request, Response } from 'express';
import type { ProductFileResponse } from '../products/types/responses/products.response.types.js';
import { DxfLibraryService } from './dxfLibrary.service.js';
import { assignDxfLibraryFileSchema, dxfLibraryFileSchema } from './schemas/dxfLibrary.schema.js';
import type { DxfLibraryEntryResponse } from './types/responses/dxfLibrary.response.types.js';

const dxfLibraryService = new DxfLibraryService();

export class DxfLibraryController {
    async getLibrary(_req: Request, res: Response<DxfLibraryEntryResponse[]>, next: NextFunction): Promise<void> {
        try {
            const entries = await dxfLibraryService.getLibrary();

            res.json(entries);
        } catch (error) {
            next(error);
        }
    }

    async downloadFile(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const query = dxfLibraryFileSchema.parse(req.query);
            const filePath = await dxfLibraryService.getFilePath(query);

            res.set('Cache-Control', 'private, no-cache');
            res.type('application/octet-stream');
            res.download(filePath);
        } catch (error) {
            next(error);
        }
    }

    async assignFile(req: Request, res: Response<ProductFileResponse>, next: NextFunction): Promise<void> {
        try {
            const body = assignDxfLibraryFileSchema.parse(req.body);
            const file = await dxfLibraryService.assignFile(body, req.session.user!);

            res.status(201).json(file);
        } catch (error) {
            next(error);
        }
    }
}
