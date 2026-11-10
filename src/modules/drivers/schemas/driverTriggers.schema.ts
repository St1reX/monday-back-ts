import { z } from 'zod';
import {
    idParamSchema,
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';
import { databaseIdSchema, queryDatabaseIdSchema } from './drivers.schema.js';

const triggerFieldsSchema = z.object({
    name: nonEmptyStringSchema.max(120),
    active: z.boolean(),
    priority: z.number().int().min(0).max(2_147_483_647),
    departmentId: databaseIdSchema,
    contractorId: databaseIdSchema.nullable(),
    pickupWarehouseId: databaseIdSchema.nullable(),
    pickupProductionSiteId: databaseIdSchema.nullable(),
    deliveryWarehouseId: databaseIdSchema.nullable(),
    deliveryProductionSiteId: databaseIdSchema.nullable(),
    maxPallets: databaseIdSchema.nullable(),
    maxWeightKg: z.number().finite().positive().nullable(),
}).strict();

export const driverTriggerIdSchema = idParamSchema.extend({ id: queryDatabaseIdSchema });

export const getDriverTriggersQuerySchema = z.object({
    active: queryBooleanSchema,
    departmentId: queryDatabaseIdSchema.optional(),
    contractorId: queryDatabaseIdSchema.optional(),
    search: nonEmptyStringSchema.max(120).optional(),
}).strict();

export const addDriverTriggerSchema = triggerFieldsSchema.extend({
    active: triggerFieldsSchema.shape.active.default(true),
    priority: triggerFieldsSchema.shape.priority.default(0),
    contractorId: triggerFieldsSchema.shape.contractorId.default(null),
    pickupWarehouseId: triggerFieldsSchema.shape.pickupWarehouseId.default(null),
    pickupProductionSiteId: triggerFieldsSchema.shape.pickupProductionSiteId.default(null),
    deliveryWarehouseId: triggerFieldsSchema.shape.deliveryWarehouseId.default(null),
    deliveryProductionSiteId: triggerFieldsSchema.shape.deliveryProductionSiteId.default(null),
    maxPallets: triggerFieldsSchema.shape.maxPallets.default(null),
    maxWeightKg: triggerFieldsSchema.shape.maxWeightKg.default(null),
});

export const patchDriverTriggerSchema = nonEmptyPatchSchema(triggerFieldsSchema);
