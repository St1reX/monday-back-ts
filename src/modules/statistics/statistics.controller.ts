import type { NextFunction, Request, Response } from 'express';
import {
    statisticsDepartmentQuerySchema,
    statisticsQuerySchema,
} from './schemas/statistics.schema.js';
import { StatisticsService } from './statistics.service.js';
import type {
    CurrentProductionStatisticsResponse,
    HistoricalStatisticsResponse,
} from './types/responses/statistics.response.types.js';

const statisticsService = new StatisticsService();

export class StatisticsController {
    async getHistoricalStatistics(
        req: Request,
        res: Response<HistoricalStatisticsResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = statisticsQuerySchema.parse(req.query);
            const statistics =
                await statisticsService.getHistoricalStatistics(query);
            res.json(statistics);
        } catch (error) {
            next(error);
        }
    }

    async getCurrentProductionStatistics(
        req: Request,
        res: Response<CurrentProductionStatisticsResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = statisticsDepartmentQuerySchema.parse(req.query);
            const statistics =
                await statisticsService.getCurrentProductionStatistics(query);
            res.json(statistics);
        } catch (error) {
            next(error);
        }
    }
}
