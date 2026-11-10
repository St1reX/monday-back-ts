import type { NextFunction, Request, Response } from 'express';
import {
    addManualDriverTransportSchema,
    driverTransportActionBodySchema,
    driverTransportIdSchema,
    getDriverTransportsQuerySchema,
} from '../schemas/driverTransports.schema.js';
import { DriverTransportsService } from '../services/driverTransports.service.js';
import type { DriverTransportResponse } from '../types/responses/driverTransports.response.types.js';

const driverTransportsService = new DriverTransportsService();

export class DriverTransportsController {
    async getTransports(req: Request, res: Response<DriverTransportResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getDriverTransportsQuerySchema.parse(req.query);
            res.json(await driverTransportsService.getTransports(query, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async getTransport(req: Request, res: Response<DriverTransportResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTransportIdSchema.parse(req.params);
            res.json(await driverTransportsService.getTransport(id));
        } catch (error) {
            next(error);
        }
    }

    async addManualTransport(req: Request, res: Response<DriverTransportResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addManualDriverTransportSchema.parse(req.body);
            res.status(201).json(await driverTransportsService.addManualTransport(input, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async acceptTransport(req: Request, res: Response<DriverTransportResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTransportIdSchema.parse(req.params);
            driverTransportActionBodySchema.parse(req.body ?? {});
            res.json(await driverTransportsService.performAction(id, 'accept', req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async pickupTransport(req: Request, res: Response<DriverTransportResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTransportIdSchema.parse(req.params);
            driverTransportActionBodySchema.parse(req.body ?? {});
            res.json(await driverTransportsService.performAction(id, 'pickup', req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async deliverTransport(req: Request, res: Response<DriverTransportResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTransportIdSchema.parse(req.params);
            driverTransportActionBodySchema.parse(req.body ?? {});
            res.json(await driverTransportsService.performAction(id, 'deliver', req.session.user!));
        } catch (error) {
            next(error);
        }
    }
}
