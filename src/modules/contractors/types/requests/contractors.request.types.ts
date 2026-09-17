import type { z } from 'zod';
import type {
    addContractorSchema,
    getContractorsQuerySchema,
    patchContractorSchema,
} from '../../schemas/contractors.schema.js';

export type GetContractorsQuery = z.infer<typeof getContractorsQuerySchema>;

export type AddContractorRequest = z.infer<typeof addContractorSchema>;

export type PatchContractorRequest = z.infer<typeof patchContractorSchema>;
