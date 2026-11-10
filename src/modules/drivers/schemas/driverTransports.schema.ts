import { z } from 'zod';
import { idParamSchema, nonEmptyStringSchema, queryBooleanSchema } from '../../../shared/schemas/common.schema.js';
import { driverTransportStatusCodes } from '../constants/drivers.const.js';

const databaseIdSchema = z.number().int().positive().max(2_147_483_647);
const queryIdSchema = z.coerce.number().int().positive().max(2_147_483_647);

export const driverTransportIdSchema = idParamSchema.extend({ id: queryIdSchema });
export const driverTransportActionBodySchema = z.object({}).strict();

export const getDriverTransportsQuerySchema = z.object({
    status: z.enum(driverTransportStatusCodes).optional(),
    source: z.enum(['manual', 'automatic']).optional(),
    departmentId: queryIdSchema.optional(),
    driverId: queryIdSchema.optional(),
    mine: queryBooleanSchema,
    beforeId: queryIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
}).strict().refine((input) => !input.mine || input.driverId === undefined, {
    message: 'Wybierz filtr mine albo driverId.',
});

export const addManualDriverTransportSchema = z.object({
    departmentId: databaseIdSchema,
    pickupWarehouseId: databaseIdSchema.nullable().default(null),
    pickupProductionSiteId: databaseIdSchema.nullable().default(null),
    deliveryWarehouseId: databaseIdSchema.nullable().default(null),
    deliveryProductionSiteId: databaseIdSchema.nullable().default(null),
    notes: nonEmptyStringSchema.max(5000),
    weightKg: z.number().finite().nonnegative().nullable().default(null),
}).strict();
