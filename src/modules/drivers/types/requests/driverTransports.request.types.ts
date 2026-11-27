import type { z } from 'zod';
import type { addManualDriverTransportSchema, getDriverTransportsQuerySchema, patchDriverTransportStatusSchema, getDriverTransportCargoQuerySchema } from '../../schemas/driverTransports.schema.js';

export type AddManualDriverTransportRequest = z.infer<typeof addManualDriverTransportSchema>;
export type GetDriverTransportCargoQuery = z.infer<typeof getDriverTransportCargoQuerySchema>;
export type GetDriverTransportsQuery = z.infer<typeof getDriverTransportsQuerySchema>;
export type PatchDriverTransportStatusRequest = z.infer<typeof patchDriverTransportStatusSchema>;
