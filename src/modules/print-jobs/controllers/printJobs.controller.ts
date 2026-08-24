import type { NextFunction, Request, Response } from 'express';
import { deleteUploadedFile } from '../../../config/multer.js';
import {
    createPrintClientSchema,
    createPrintJobSchema,
    listPrintJobsQuerySchema,
    patchPrintJobStatusSchema,
    printClientIdSchema,
    printJobIdSchema,
} from '../schemas/printJobs.schema.js';
import { PrintClientsService } from '../services/printClients.service.js';
import { PrintJobsService } from '../services/printJobs.service.js';
import type {
    ClaimPrintJobsResponse,
    PrintClientResponse,
    PrintDepartmentResponse,
    PrintJobActionResponse,
    PrintJobResponse,
} from '../types/printJobs.response.types.js';
import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';
import { parsePrintJobUpload } from '../uploads/printJobs.upload.js';

const printJobsService = new PrintJobsService();
const printClientsService = new PrintClientsService();

export class PrintJobsController {
    async listDepartments(
        _req: Request,
        res: Response<PrintDepartmentResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const departments = await printJobsService.listDepartments();

            res.json(departments);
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

    async listClients(
        _req: Request,
        res: Response<PrintClientResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const clients = await printClientsService.listClients();

            res.json(clients);
        } catch (error) {
            next(error);
        }
    }

    async getClient(
        req: Request,
        res: Response<PrintClientResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = printClientIdSchema.parse(req.params);
            const client = await printClientsService.getClient(params.clientId);

            res.json(client);
        } catch (error) {
            next(error);
        }
    }

    async createClient(
        req: Request,
        res: Response<PrintClientResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = createPrintClientSchema.parse(req.body);
            const client = await printClientsService.createClient(input);

            res.status(201).json(client);
        } catch (error) {
            next(error);
        }
    }

    async deleteClient(
        req: Request,
        res: Response<PrintJobActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = printClientIdSchema.parse(req.params);

            await printClientsService.deleteClient(params.clientId);

            res.json({ message: 'Print client successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async listClientJobs(
        req: Request,
        res: Response<PrintJobResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = printClientIdSchema.parse(req.params);
            const jobs = await printClientsService.listClientJobs(params.clientId);

            res.json(jobs);
        } catch (error) {
            next(error);
        }
    }

    async listJobs(
        req: Request,
        res: Response<PrintJobResponse[]>,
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
