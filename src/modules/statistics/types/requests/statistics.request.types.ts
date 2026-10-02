import type { z } from 'zod';
import type {
    dailyPerformanceStatisticsQuerySchema,
    statisticsDepartmentQuerySchema,
    statisticsQuerySchema,
} from '../../schemas/statistics.schema.js';

export type StatisticsQuery = z.infer<typeof statisticsQuerySchema>;

export type StatisticsDepartmentQuery = z.infer<
    typeof statisticsDepartmentQuerySchema
>;

export type DailyPerformanceStatisticsQuery = z.infer<
    typeof dailyPerformanceStatisticsQuerySchema
>;
