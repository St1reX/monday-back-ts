import type { NextFunction, Request, Response } from 'express';
import { DxfLibraryService } from './dxfLibrary.service.js';
import { dxfLibraryFileSchema } from './schemas/dxfLibrary.schema.js';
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
}
