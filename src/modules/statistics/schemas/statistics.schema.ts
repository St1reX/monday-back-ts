import { z } from 'zod';
import moment from '../../../shared/utils/date/formatDate.js';
import { nonEmptyStringSchema } from '../../../shared/schemas/common.schema.js';

const dateQuerySchema = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .transform((value) => moment.utc(value).startOf('day').toDate())
    .refine((value) => !Number.isNaN(value.getTime()), 'Nieprawidłowa data.');

export const statisticsDepartmentQuerySchema = z.object({
    department: nonEmptyStringSchema.optional().default('all'),
});

export const statisticsQuerySchema = statisticsDepartmentQuerySchema
    .extend({
        dateFrom: dateQuerySchema.optional(),
        dateTo: dateQuerySchema.optional(),
    })
    .refine(
        (input) =>
            !input.dateFrom || !input.dateTo || input.dateFrom <= input.dateTo,
        {
            message:
                'Data początkowa nie może być późniejsza niż data końcowa.',
        },
    );

export const dailyPerformanceStatisticsQuerySchema =
    statisticsDepartmentQuerySchema.extend({
        dateFrom: dateQuerySchema,
        dateTo: dateQuerySchema,
    })
    .refine((input) => input.dateFrom <= input.dateTo, {
        message: 'Data początkowa nie może być późniejsza niż data końcowa.',
    });
