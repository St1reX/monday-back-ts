import { z } from 'zod';
import {
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    nullableDateSchema,
    nullableIntSchema,
    nullableTextSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';

export const orderItemIdSchema = z.object({
    orderId: positiveIntSchema,
    itemId: positiveIntSchema,
});

export const orderItemsOrderIdSchema = z.object({
    orderId: positiveIntSchema,
});

export const orderItemsBatchQuerySchema = z.object({
    orderIds: z
        .string()
        .optional()
        .default('')
        .transform((value) => value
            .split(',')
            .map((item) => Number(item.trim()))
            .filter((item) => Number.isInteger(item) && item > 0)),
});

export const getOrderItemStatusesQuerySchema = z.object({
    departmentId: positiveIntSchema.optional(),
});

export const createOrderItemSchema = z.object({
    productId: positiveIntSchema,
    laserId: positiveIntSchema.nullable().optional(),
    status: nonEmptyStringSchema.nullable(),
    laserStatus: nonEmptyStringSchema,
    quantity: positiveIntSchema,
    assignedToId: positiveIntSchema.nullable().optional(),
    notes: nullableTextSchema,
    sortOrder: nullableIntSchema.optional(),
    cutAt: nullableDateSchema,
    finishedAt: nullableDateSchema,
});

export const patchOrderItemSchema = nonEmptyPatchSchema(createOrderItemSchema.extend({
    expectedUpdatedAt: z.string().datetime({ offset: true }).optional(),
}));

export const patchOrderItemStatusSchema = z.object({
    status: nonEmptyStringSchema.nullable(),
    expectedUpdatedAt: z.string().datetime({ offset: true }).optional(),
});

export const patchOrderItemLaserStatusSchema = z.object({
    laserStatus: nonEmptyStringSchema,
    expectedUpdatedAt: z.string().datetime({ offset: true }).optional(),
});
