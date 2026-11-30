import { z } from 'zod';
import {
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    expectedUpdatedAtSchema,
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
    departmentId: positiveIntSchema,
});

export const patchOrderItemSchema = nonEmptyPatchSchema(z.object({
    laserId: positiveIntSchema.nullable().optional(),
    status: nonEmptyStringSchema.nullable(),
    assignedToId: positiveIntSchema.nullable().optional(),
    manualDimensions: nullableTextSchema,
    notes: nullableTextSchema,
    expectedUpdatedAt: expectedUpdatedAtSchema,
}));

export const patchOrderItemStatusSchema = z.object({
    status: nonEmptyStringSchema.nullable(),
    expectedUpdatedAt: expectedUpdatedAtSchema,
});

export const patchOrderItemLaserStatusSchema = z.object({
    laserStatus: nonEmptyStringSchema,
    expectedUpdatedAt: expectedUpdatedAtSchema,
});

export const assignUnassignedOrderItemsMachineSchema = z.object({
    machineId: positiveIntSchema,
});
