import type { NextFunction, Request, Response } from 'express';
import { getDriverTransportCargoQuerySchema } from '../schemas/driverTransports.schema.js';
import { DriverTransportsService } from '../services/driverTransports.service.js';
import type {
    DriverCargoOrderResponse,
    DriverCargoLaserResponse,
    DriverCargoDepartmentResponse,
    DriverTransportCargoResponse,
} from '../types/responses/driverTransportCargo.response.types.js';

const service = new DriverTransportsService();

export class DriverTransportCargoController {
    async getOrders(req: Request, res: Response<DriverCargoOrderResponse[]>, next: NextFunction): Promise<void> {
        try {
            res.json(await service.getCargoOrders(req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async getLasers(_req: Request, res: Response<DriverCargoLaserResponse[]>, next: NextFunction): Promise<void> {
        try {
            res.json(await service.getCargoLasers());
        } catch (error) {
            next(error);
        }
    }

    async getDepartments(
        req: Request,
        res: Response<DriverCargoDepartmentResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            res.json(await service.getCargoDepartments(req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async getCargo(req: Request, res: Response<DriverTransportCargoResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getDriverTransportCargoQuerySchema.parse(req.query);
            res.json(await service.getCargo(query, req.session.user!));
        } catch (error) {
            next(error);
        }
    }
}
