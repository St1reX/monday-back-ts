import type { NextFunction, Request, Response } from 'express';
import { deleteUploadedFile } from '../../../config/multer.js';
import {
    createPrintJobSchema,
    listPrintJobsQuerySchema,
    patchPrintJobStatusSchema,
    printJobIdSchema,
} from '../schemas/printJobs.schema.js';
import { PrintJobsService } from '../services/printJobs.service.js';
import type {
    ClaimPrintJobsResponse,
    PrintProductionSiteResponse,
    PrintJobResponse,
    PrintJobsPageResponse,
    PrintWarehouseResponse,
} from '../types/responses/printJobs.response.types.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';
import { parsePrintJobUpload } from '../uploads/printJobs.upload.js';

const printJobsService = new PrintJobsService();

export class PrintJobsController {
    async listProductionSites(
        _req: Request,
        res: Response<PrintProductionSiteResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const productionSites = await printJobsService.listProductionSites();

            res.json(productionSites);
        } catch (error) {
            next(error);
        }
    }

    async listWarehouses(
        _req: Request,
        res: Response<PrintWarehouseResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const warehouses = await printJobsService.listWarehouses();

            res.json(warehouses);
        } catch (error) {
            next(error);
        }
    }

    async listStatuses(
        _req: Request,
        res: Response<StatusResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const statuses = await printJobsService.listStatuses();

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async listJobs(
        req: Request,
        res: Response<PrintJobsPageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = listPrintJobsQuerySchema.parse(req.query);
            const jobs = await printJobsService.listJobs(query);

            res.json(jobs);
        } catch (error) {
            next(error);
        }
    }

    async createJob(
        req: Request,
        res: Response<PrintJobResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = createPrintJobSchema.parse(req.body);
            const job = await printJobsService.createJob(input, parsePrintJobUpload(req));

            res.status(201).json(job);
        } catch (error) {
            await deleteUploadedFile(req.file);
            next(error);
        }
    }

    async patchJobStatus(
        req: Request,
        res: Response<PrintJobResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = printJobIdSchema.parse(req.params);
            const input = patchPrintJobStatusSchema.parse(req.body);
            const job = await printJobsService.updateJobStatus(params.jobId, input);

            res.json(job);
        } catch (error) {
            next(error);
        }
    }

    async claimJobs(
        req: Request,
        res: Response<ClaimPrintJobsResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const result = await printJobsService.claimJobs(req.printClient!);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    async completeJob(
        req: Request,
        res: Response<PrintJobResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = printJobIdSchema.parse(req.params);
            const job = await printJobsService.completeJob(params.jobId, req.printClient!);

            res.json(job);
        } catch (error) {
            next(error);
        }
    }

    async failJob(
        req: Request,
        res: Response<PrintJobResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = printJobIdSchema.parse(req.params);
            const job = await printJobsService.failJob(params.jobId, req.printClient!);

            res.json(job);
        } catch (error) {
            next(error);
        }
    }
}
