import type { NextFunction, Request, Response } from 'express';
import {
    addManualDriverTransportSchema,
    driverTransportActionBodySchema,
    driverTransportIdSchema,
    getDriverTransportsQuerySchema,
    patchDriverTransportStatusSchema,
} from '../schemas/driverTransports.schema.js';
import { DriverTransportsService } from '../services/driverTransports.service.js';
import type { ActiveDriverTransportResponse, DriverTransportLocationResponse, DriverTransportResponse, DriverTransportUserResponse } from '../types/responses/driverTransports.response.types.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';

const driverTransportsService = new DriverTransportsService();

export class DriverTransportsController {
    async cancelTransport(req: Request, res: Response<DriverTransportResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTransportIdSchema.parse(req.params);
            driverTransportActionBodySchema.parse(req.body ?? {});
            res.json(await driverTransportsService.cancelTransport(id, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async patchTransportStatus(req: Request, res: Response<DriverTransportResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTransportIdSchema.parse(req.params);
            const input = patchDriverTransportStatusSchema.parse(req.body);
            res.json(await driverTransportsService.patchTransportStatus(id, input, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async getTransportLocations(_req: Request, res: Response<DriverTransportLocationResponse[]>, next: NextFunction): Promise<void> {
        try {
            res.json(await driverTransportsService.getTransportLocations());
        } catch (error) {
            next(error);
        }
    }

    async getActiveTransports(_req: Request, res: Response<ActiveDriverTransportResponse[]>, next: NextFunction): Promise<void> {
        try {
            res.json(await driverTransportsService.getActiveTransports());
        } catch (error) {
            next(error);
        }
    }

    async getStatuses(_req: Request, res: Response<StatusResponse[]>, next: NextFunction): Promise<void> {
        try {
            res.json(await driverTransportsService.getStatuses());
        } catch (error) {
            next(error);
        }
    }

    async getDrivers(_req: Request, res: Response<DriverTransportUserResponse[]>, next: NextFunction): Promise<void> {
        try {
            res.json(await driverTransportsService.getDrivers());
        } catch (error) {
            next(error);
        }
    }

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
            res.json(await driverTransportsService.acceptTransport(id, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async pickupTransport(req: Request, res: Response<DriverTransportResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTransportIdSchema.parse(req.params);
            driverTransportActionBodySchema.parse(req.body ?? {});
            res.json(await driverTransportsService.pickupTransport(id, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async deliverTransport(req: Request, res: Response<DriverTransportResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = driverTransportIdSchema.parse(req.params);
            driverTransportActionBodySchema.parse(req.body ?? {});
            res.json(await driverTransportsService.deliverTransport(id, req.session.user!));
        } catch (error) {
            next(error);
        }
    }
}
