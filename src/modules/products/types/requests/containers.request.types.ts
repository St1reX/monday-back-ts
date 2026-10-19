import type { z } from 'zod';
import type { createContainerSchema, patchContainerSchema } from '../../schemas/products.schema.js';

export type CreateContainerRequest = z.infer<typeof createContainerSchema>;

export type PatchContainerRequest = z.infer<typeof patchContainerSchema>;
