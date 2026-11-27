import { z } from 'zod';
import { idParamSchema, nonEmptyStringSchema, queryBooleanSchema } from '../../../shared/schemas/common.schema.js';
import { driverTransportStatusCodes, driverTransportTypes } from '../constants/drivers.const.js';
import { databaseIdSchema, queryDatabaseIdSchema } from './drivers.schema.js';

export const driverTransportIdSchema = idParamSchema.extend({ id: queryDatabaseIdSchema });
export const driverTransportActionBodySchema = z.object({}).strict();
export const getDriverTransportCargoQuerySchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('container'),
        orderIds: z.preprocess((value) => typeof value === 'string' ? value.split(',') : value,
            z.array(queryDatabaseIdSchema).min(1).max(500)),
    }).strict(),
    z.object({ type: z.literal('cut_parts'), laserId: queryDatabaseIdSchema }).strict(),
    z.object({ type: z.literal('finished_shortages'), departmentId: queryDatabaseIdSchema }).strict(),
]);

const expectedCargoSchema = z.array(z.object({
    kind: z.enum(['pallet', 'order_item', 'shortage']),
    id: databaseIdSchema,
    quantity: z.number().int().positive(),
}).strict()).max(10000);
export const patchDriverTransportStatusSchema = z.object({
    status: z.enum(driverTransportStatusCodes),
    driverId: databaseIdSchema.nullable(),
}).strict().refine((input) => !['accepted', 'picked_up', 'delivered'].includes(input.status) || input.driverId !== null, {
    message: 'Wybierz kierowcę dla tego statusu.',
    path: ['driverId'],
});

export const getDriverTransportsQuerySchema = z.object({
    status: z.enum(driverTransportStatusCodes).optional(),
    source: z.enum(['manual', 'automatic']).optional(),
    type: z.enum(driverTransportTypes).optional(),
    departmentId: queryDatabaseIdSchema.optional(),
    driverId: queryDatabaseIdSchema.optional(),
    mine: queryBooleanSchema,
    beforeId: queryDatabaseIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
}).strict().refine((input) => !input.mine || input.driverId === undefined, {
    message: 'Wybierz filtr mine albo driverId.',
});

export const addManualDriverTransportSchema = z.object({
    expectedCargo: expectedCargoSchema.optional(),
    type: z.enum(driverTransportTypes).default('custom'),
    palletIds: z.array(databaseIdSchema).max(10000).default([]),
    orderItemIds: z.array(databaseIdSchema).max(10000).default([]),
    shortageIds: z.array(databaseIdSchema).max(10000).default([]),
    departmentId: databaseIdSchema.nullable().default(null),
    pickupWarehouseId: databaseIdSchema.nullable().default(null),
    pickupProductionSiteId: databaseIdSchema.nullable().default(null),
    deliveryWarehouseId: databaseIdSchema.nullable().default(null),
    deliveryProductionSiteId: databaseIdSchema.nullable().default(null),
    notes: nonEmptyStringSchema.max(5000).nullable().default(null),
    weightKg: z.number().finite().nonnegative().nullable().default(null),
}).strict();
