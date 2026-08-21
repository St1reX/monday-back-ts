import type { z } from 'zod';
import type {
    addPermissionModuleSchema,
    getPermissionModulesQuerySchema,
    patchPermissionModuleSchema,
} from '../schemas/permissions.schema.js';

export type GetPermissionModulesQuery = z.infer<typeof getPermissionModulesQuerySchema>;

export type AddPermissionModuleRequest = z.infer<typeof addPermissionModuleSchema>;

export type PatchPermissionModuleRequest = z.infer<typeof patchPermissionModuleSchema>;
