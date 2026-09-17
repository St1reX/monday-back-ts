import type { NextFunction, Request, Response } from 'express';
import {
    createPrintClientSchema,
    printClientIdSchema,
} from '../schemas/printJobs.schema.js';
import { PrintClientsService } from '../services/printClients.service.js';
import type {
    PrintClientResponse,
    PrintJobActionResponse,
    PrintJobResponse,
} from '../types/responses/printJobs.response.types.js';

const printClientsService = new PrintClientsService();

export class PrintClientsController {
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
}
