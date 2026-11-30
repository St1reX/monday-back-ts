import type { NextFunction, Request, Response } from 'express';
import {
    addMachineSchema,
    getMachinesQuerySchema,
    laserHistoryQuerySchema,
    machineIdSchema,
    patchMachineSchema,
} from './schemas/machines.schema.js';
import { MachinesService } from './machines.service.js';
import type {
    DeleteMachineResponse,
    MachineResponse,
    LaserQueueItemResponse,
} from './types/responses/machines.response.types.js';

const machinesService = new MachinesService();

export class MachinesController {
    async getMachines(req: Request, res: Response<MachineResponse[]>, next: NextFunction): Promise<void> {
        try {
            const machines = await machinesService.getMachines(getMachinesQuerySchema.parse(req.query));

            res.json(machines);
        } catch (error) {
            next(error);
        }
    }

    async getLaserOrders(req: Request, res: Response<LaserQueueItemResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = machineIdSchema.parse(req.params);
            const items = await machinesService.getLaserOrders(params.id);

            res.json(items);
        } catch (error) {
            next(error);
        }
    }

    async getLaserHistory(req: Request, res: Response<LaserQueueItemResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = machineIdSchema.parse(req.params);
            const query = laserHistoryQuerySchema.parse(req.query);
            const history = await machinesService.getLaserHistory(params.id, query.days);

            res.json(history);
        } catch (error) {
            next(error);
        }
    }

    async getMachine(req: Request, res: Response<MachineResponse>, next: NextFunction): Promise<void> {
        try {
            const params = machineIdSchema.parse(req.params);
            const machine = await machinesService.getMachine(params.id);

            res.json(machine);
        } catch (error) {
            next(error);
        }
    }

    async addMachine(req: Request, res: Response<MachineResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addMachineSchema.parse(req.body);
            const machine = await machinesService.addMachine(input);

            res.status(201).json(machine);
        } catch (error) {
            next(error);
        }
    }

    async patchMachine(req: Request, res: Response<MachineResponse>, next: NextFunction): Promise<void> {
        try {
            const params = machineIdSchema.parse(req.params);
            const input = patchMachineSchema.parse(req.body);
            const machine = await machinesService.patchMachine(params.id, input);

            res.json(machine);
        } catch (error) {
            next(error);
        }
    }

    async deleteMachine(req: Request, res: Response<DeleteMachineResponse>, next: NextFunction): Promise<void> {
        try {
            const params = machineIdSchema.parse(req.params);

            await machinesService.deleteMachine(params.id);

            res.json({ message: 'Maszyna została wyłączona.' });
        } catch (error) {
            next(error);
        }
    }
}
