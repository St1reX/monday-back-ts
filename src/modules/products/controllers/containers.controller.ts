import type { NextFunction, Request, Response } from 'express';
import { containerIdSchema, createContainerSchema, patchContainerSchema } from '../schemas/products.schema.js';
import { ContainersService } from '../services/containers.service.js';
import type { ContainerResponse } from '../types/responses/products.response.types.js';

const containersService = new ContainersService();

export class ContainersController {
    async getContainers(_req: Request, res: Response<ContainerResponse[]>, next: NextFunction): Promise<void> {
        try {
            const containers = await containersService.getContainers();

            res.json(containers);
        } catch (error) {
            next(error);
        }
    }

    async createContainer(req: Request, res: Response<ContainerResponse>, next: NextFunction): Promise<void> {
        try {
            const input = createContainerSchema.parse(req.body);
            const container = await containersService.createContainer(input);

            res.status(201).json(container);
        } catch (error) {
            next(error);
        }
    }

    async patchContainer(req: Request, res: Response<ContainerResponse>, next: NextFunction): Promise<void> {
        try {
            const params = containerIdSchema.parse(req.params);
            const input = patchContainerSchema.parse(req.body);
            const container = await containersService.patchContainer(params.containerId, input);

            res.json(container);
        } catch (error) {
            next(error);
        }
    }

    async deleteContainer(req: Request, res: Response<{ message: string }>, next: NextFunction): Promise<void> {
        try {
            const params = containerIdSchema.parse(req.params);

            await containersService.deleteContainer(params.containerId);

            res.json({ message: 'Jednostka pomocnicza została usunięta.' });
        } catch (error) {
            next(error);
        }
    }
}
