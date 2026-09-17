import type { NextFunction, Request, Response } from 'express';
import {
    deleteUploadedFile,
    toUploadPublicPath,
} from '../../config/multer.js';
import {
    addContractorSchema,
    contractorIdSchema,
    getContractorsQuerySchema,
    patchContractorSchema,
} from './schemas/contractors.schema.js';
import { ContractorsService } from './contractors.service.js';
import type {
    ContractorCourierResponse,
    ContractorResponse,
    DeleteContractorResponse,
} from './types/responses/contractors.response.types.js';

const contractorsService = new ContractorsService();

export class ContractorsController {
    async getContractors(req: Request, res: Response<ContractorResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getContractorsQuerySchema.parse(req.query);
            const contractors = await contractorsService.getContractors(query);

            res.json(contractors);
        } catch (error) {
            next(error);
        }
    }

    async getContractor(req: Request, res: Response<ContractorResponse>, next: NextFunction): Promise<void> {
        try {
            const params = contractorIdSchema.parse(req.params);
            const contractor = await contractorsService.getContractor(params.id);

            res.json(contractor);
        } catch (error) {
            next(error);
        }
    }

    getCourierOptions(_req: Request, res: Response<ContractorCourierResponse[]>): void {
        res.json(contractorsService.getCourierOptions());
    }

    async addContractor(req: Request, res: Response<ContractorResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addContractorSchema.parse(req.body);
            const photo = req.file ? toUploadPublicPath(req.file.path) : null;
            const contractor = await contractorsService.addContractor(input, photo);

            res.status(201).json(contractor);
        } catch (error) {
            await deleteUploadedFile(req.file);
            next(error);
        }
    }

    async patchContractor(req: Request, res: Response<ContractorResponse>, next: NextFunction): Promise<void> {
        try {
            const params = contractorIdSchema.parse(req.params);
            const input = patchContractorSchema.parse(req.body);
            const photo = req.file ? toUploadPublicPath(req.file.path) : null;
            const contractor = await contractorsService.patchContractor(params.id, input, photo);

            res.json(contractor);
        } catch (error) {
            await deleteUploadedFile(req.file);
            next(error);
        }
    }

    async deleteContractor(req: Request, res: Response<DeleteContractorResponse>, next: NextFunction): Promise<void> {
        try {
            const params = contractorIdSchema.parse(req.params);

            await contractorsService.deleteContractor(params.id);

            res.json({ message: 'Contractor successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
