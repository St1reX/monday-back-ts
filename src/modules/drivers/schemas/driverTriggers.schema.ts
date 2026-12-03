import { z } from 'zod';

import {
    idParamSchema,
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';
import { databaseIdSchema, queryDatabaseIdSchema } from './drivers.schema.js';
import { driverTransportTypes } from '../constants/drivers.const.js';

const triggerFieldsSchema = z
    .object({
        type: z.enum(driverTransportTypes),
        isCronTrigger: z.boolean(),
        name: nonEmptyStringSchema.max(120),
        active: z.boolean(),
        priority: z.number().int().min(0).max(2_147_483_647),
        departmentId: databaseIdSchema.nullable(),
        laserId: databaseIdSchema.nullable(),
        scheduleDays: z
            .array(z.number().int().min(1).max(7))
            .max(7)
            .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
        scheduleTimes: z
            .array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Podaj godzinę w formacie HH:mm.'))
            .max(24)
            .transform((times) => [...new Set(times)].sort()),
        contractorId: databaseIdSchema.nullable(),
        pickupWarehouseId: databaseIdSchema.nullable(),
        pickupProductionSiteId: databaseIdSchema.nullable(),
        deliveryWarehouseId: databaseIdSchema.nullable(),
        deliveryProductionSiteId: databaseIdSchema.nullable(),
        maxPallets: databaseIdSchema.nullable(),
        maxWeightKg: z.number().finite().positive().nullable(),
    })
    .strict();

export const driverTriggerIdSchema = idParamSchema.extend({ id: queryDatabaseIdSchema });

export const getDriverTriggersQuerySchema = z
    .object({
        active: queryBooleanSchema,
        departmentId: queryDatabaseIdSchema.optional(),
        contractorId: queryDatabaseIdSchema.optional(),
        search: nonEmptyStringSchema.max(120).optional(),
    })
    .strict();

export const addDriverTriggerSchema = triggerFieldsSchema.extend({
    type: triggerFieldsSchema.shape.type.default(driverTransportTypes.container),
    isCronTrigger: triggerFieldsSchema.shape.isCronTrigger.default(false),
    departmentId: triggerFieldsSchema.shape.departmentId.default(null),
    laserId: triggerFieldsSchema.shape.laserId.default(null),
    scheduleDays: triggerFieldsSchema.shape.scheduleDays.default([]),
    scheduleTimes: triggerFieldsSchema.shape.scheduleTimes.default([]),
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
