import type { NextFunction, Request, Response } from 'express';
import {
    addScheduleEntrySchema,
    getScheduleEntriesQuerySchema,
    patchScheduleEntrySchema,
    scheduleEntryIdSchema,
} from './schemas/schedule.schema.js';
import { ScheduleService } from './schedule.service.js';
import type {
    DeleteScheduleEntryResponse,
    ScheduleDepartmentResponse,
    ScheduleEntryResponse,
} from './types/responses/schedule.response.types.js';

const scheduleService = new ScheduleService();

export class ScheduleController {
    async getDepartments(
        req: Request,
        res: Response<ScheduleDepartmentResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const departments = await scheduleService.getDepartments(req.session.user!);

            res.json(departments);
        } catch (error) {
            next(error);
        }
    }

    async getEntries(
        req: Request,
        res: Response<ScheduleEntryResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = getScheduleEntriesQuerySchema.parse(req.query);
            const entries = await scheduleService.getEntries(query, req.session.user!);

            res.json(entries);
        } catch (error) {
            next(error);
        }
    }

    async addEntry(
        req: Request,
        res: Response<ScheduleEntryResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = addScheduleEntrySchema.parse(req.body);
            const entry = await scheduleService.addEntry(input, req.session.user!);

            res.status(201).json(entry);
        } catch (error) {
            next(error);
        }
    }

    async patchEntry(
        req: Request,
        res: Response<ScheduleEntryResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = scheduleEntryIdSchema.parse(req.params);
            const input = patchScheduleEntrySchema.parse(req.body);
            const entry = await scheduleService.patchEntry(params.id, input, req.session.user!);

            res.json(entry);
        } catch (error) {
            next(error);
        }
    }

    async deleteEntry(
        req: Request,
        res: Response<DeleteScheduleEntryResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = scheduleEntryIdSchema.parse(req.params);

            await scheduleService.deleteEntry(params.id, req.session.user!);

            res.json({ message: 'Schedule entry successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
