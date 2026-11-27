import type { z } from 'zod';
import type { addManualDriverTransportSchema, getDriverTransportsQuerySchema, patchDriverTransportStatusSchema } from '../../schemas/driverTransports.schema.js';

export type AddManualDriverTransportRequest = z.infer<typeof addManualDriverTransportSchema>;
export type GetDriverTransportsQuery = z.infer<typeof getDriverTransportsQuerySchema>;
export type PatchDriverTransportStatusRequest = z.infer<typeof patchDriverTransportStatusSchema>;
