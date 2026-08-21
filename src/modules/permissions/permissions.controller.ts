import type { NextFunction, Request, Response } from 'express';
import {
    addPermissionModuleSchema,
    getPermissionModulesQuerySchema,
    patchPermissionModuleSchema,
    permissionModuleIdSchema,
} from './schemas/permissions.schema.js';
import { PermissionsService } from './permissions.service.js';
import type {
    DeletePermissionModuleResponse,
    PermissionModuleResponse,
} from './types/permissions.response.types.js';

const permissionsService = new PermissionsService();

export class PermissionsController {
    async getModules(req: Request, res: Response<PermissionModuleResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getPermissionModulesQuerySchema.parse(req.query);
            const modules = await permissionsService.getModules(query);

            res.json(modules);
        } catch (error) {
            next(error);
        }
    }

    async getModule(req: Request, res: Response<PermissionModuleResponse>, next: NextFunction): Promise<void> {
        try {
            const params = permissionModuleIdSchema.parse(req.params);
            const module = await permissionsService.getModule(params.id);

            res.json(module);
        } catch (error) {
            next(error);
        }
    }

    async addModule(req: Request, res: Response<PermissionModuleResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addPermissionModuleSchema.parse(req.body);
            const module = await permissionsService.addModule(input);

            res.status(201).json(module);
        } catch (error) {
            next(error);
        }
    }

    async patchModule(req: Request, res: Response<PermissionModuleResponse>, next: NextFunction): Promise<void> {
        try {
            const params = permissionModuleIdSchema.parse(req.params);
            const input = patchPermissionModuleSchema.parse(req.body);
            const module = await permissionsService.patchModule(params.id, input);

            res.json(module);
        } catch (error) {
            next(error);
        }
    }

    async deleteModule(
        req: Request,
        res: Response<DeletePermissionModuleResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = permissionModuleIdSchema.parse(req.params);

            await permissionsService.deleteModule(params.id);

            res.json({ message: 'Permission module successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
