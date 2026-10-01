import type { NextFunction, Request, Response } from 'express';
import {
    addDepartmentSchema,
    departmentIdSchema,
    getDepartmentsQuerySchema,
    patchDepartmentSettingsSchema,
    patchDepartmentSchema,
} from './schemas/departments.schema.js';
import { DepartmentsService } from './departments.service.js';
import type {
    DeleteDepartmentResponse,
    DepartmentResponse,
    DepartmentSettingsOptionsResponse,
    DepartmentSettingsResponse,
} from './types/responses/departments.response.types.js';

const departmentsService = new DepartmentsService();

export class DepartmentsController {
    async getDepartments(req: Request, res: Response<DepartmentResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getDepartmentsQuerySchema.parse(req.query);
            const departments = await departmentsService.getDepartments(query);

            res.json(departments);
        } catch (error) {
            next(error);
        }
    }

    async getDepartment(req: Request, res: Response<DepartmentResponse>, next: NextFunction): Promise<void> {
        try {
            const params = departmentIdSchema.parse(req.params);
            const department = await departmentsService.getDepartment(params.id);

            res.json(department);
        } catch (error) {
            next(error);
        }
    }

    async getDepartmentSettings(
        _req: Request,
        res: Response<DepartmentSettingsOptionsResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            res.json(await departmentsService.getDepartmentSettings());
        } catch (error) {
            next(error);
        }
    }

    async patchDepartmentSettings(
        req: Request,
        res: Response<DepartmentSettingsResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = departmentIdSchema.parse(req.params);
            const input = patchDepartmentSettingsSchema.parse(req.body);
            res.json(await departmentsService.patchDepartmentSettings(params.id, input));
        } catch (error) {
            next(error);
        }
    }

    async addDepartment(req: Request, res: Response<DepartmentResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addDepartmentSchema.parse(req.body);
            const department = await departmentsService.addDepartment(input);

            res.status(201).json(department);
        } catch (error) {
            next(error);
        }
    }

    async patchDepartment(req: Request, res: Response<DepartmentResponse>, next: NextFunction): Promise<void> {
        try {
            const params = departmentIdSchema.parse(req.params);
            const input = patchDepartmentSchema.parse(req.body);
            const department = await departmentsService.patchDepartment(params.id, input);

            res.json(department);
        } catch (error) {
            next(error);
        }
    }

    async deleteDepartment(req: Request, res: Response<DeleteDepartmentResponse>, next: NextFunction): Promise<void> {
        try {
            const params = departmentIdSchema.parse(req.params);

            await departmentsService.deleteDepartment(params.id);

            res.json({ message: 'Department successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
