import type { z } from 'zod';
import type { addMachineSchema, patchMachineSchema, getMachinesQuerySchema } from '../../schemas/machines.schema.js';

export type AddMachineRequest = z.infer<typeof addMachineSchema>;
export type PatchMachineRequest = z.infer<typeof patchMachineSchema>;
export type GetMachinesQuery = z.infer<typeof getMachinesQuerySchema>;
