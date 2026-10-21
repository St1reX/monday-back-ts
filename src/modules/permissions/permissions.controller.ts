import type { NextFunction, Request, Response } from 'express';
import {
    addPermissionModuleSchema,
    getPermissionModulesQuerySchema,
    patchPermissionModuleSchema,
    permissionModuleIdSchema,
    addPermissionRoleSchema,
    patchPermissionRoleSchema,
    permissionRoleIdSchema,
    addPermissionUserSchema,
    patchPermissionUserSchema,
    patchPermissionUserPasswordSchema,
    permissionUserIdSchema,
} from './schemas/permissions.schema.js';
import { PermissionsService } from './permissions.service.js';
import type {
    DeletePermissionModuleResponse,
    PermissionModuleResponse,
    PermissionAccessOptionsResponse,
    PermissionUserResponse,
    PermissionRoleResponse,
} from './types/responses/permissions.response.types.js';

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

    async getAccessOptions(_req: Request, res: Response<PermissionAccessOptionsResponse>, next: NextFunction): Promise<void> {
        try {
            res.json(await permissionsService.getAccessOptions());
        } catch (error) {
            next(error);
        }
    }

    async getRoles(_req: Request, res: Response<PermissionRoleResponse[]>, next: NextFunction): Promise<void> {
        try {
            res.json(await permissionsService.getRoles());
        } catch (error) {
            next(error);
        }
    }

    async getRole(req: Request, res: Response<PermissionRoleResponse>, next: NextFunction): Promise<void> {
        try {
            const params = permissionRoleIdSchema.parse(req.params);
            res.json(await permissionsService.getRole(params.id));
        } catch (error) {
            next(error);
        }
    }

    async addRole(req: Request, res: Response<PermissionRoleResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addPermissionRoleSchema.parse(req.body);
            res.status(201).json(await permissionsService.addRole(input));
        } catch (error) {
            next(error);
        }
    }

    async patchRole(req: Request, res: Response<PermissionRoleResponse>, next: NextFunction): Promise<void> {
        try {
            const params = permissionRoleIdSchema.parse(req.params);
            const input = patchPermissionRoleSchema.parse(req.body);
            res.json(await permissionsService.patchRole(params.id, input));
        } catch (error) {
            next(error);
        }
    }

    async deleteRole(req: Request, res: Response<{ message: string }>, next: NextFunction): Promise<void> {
        try {
            const params = permissionRoleIdSchema.parse(req.params);
            await permissionsService.deleteRole(params.id);
            res.json({ message: 'Rola została usunięta.' });
        } catch (error) {
            next(error);
        }
    }

    async getUsers(_req: Request, res: Response<PermissionUserResponse[]>, next: NextFunction): Promise<void> {
        try {
            res.json(await permissionsService.getUsers());
        } catch (error) {
            next(error);
        }
    }

    async addUser(req: Request, res: Response<PermissionUserResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addPermissionUserSchema.parse(req.body);
            res.status(201).json(await permissionsService.addUser(input));
        } catch (error) {
            next(error);
        }
    }

    async patchUser(req: Request, res: Response<PermissionUserResponse>, next: NextFunction): Promise<void> {
        try {
            const params = permissionUserIdSchema.parse(req.params);
            const input = patchPermissionUserSchema.parse(req.body);
            res.json(await permissionsService.patchUser(params.id, input));
        } catch (error) {
            next(error);
        }
    }

    async patchUserPassword(req: Request, res: Response<{ success: true }>, next: NextFunction): Promise<void> {
        try {
            const params = permissionUserIdSchema.parse(req.params);
            const input = patchPermissionUserPasswordSchema.parse(req.body);
            await permissionsService.patchUserPassword(params.id, input);
            res.json({ success: true });
        } catch (error) {
            next(error);
        }
    }

    async deleteUser(req: Request, res: Response<{ message: string }>, next: NextFunction): Promise<void> {
        try {
            const params = permissionUserIdSchema.parse(req.params);
            await permissionsService.deleteUser(params.id, req.session.user!.id);
            res.json({ message: 'Użytkownik został usunięty.' });
        } catch (error) {
            next(error);
        }
    }
}
