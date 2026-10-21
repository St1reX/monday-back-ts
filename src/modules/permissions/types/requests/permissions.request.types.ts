import type { z } from 'zod';
import type {
    addPermissionModuleSchema,
    getPermissionModulesQuerySchema,
    patchPermissionModuleSchema,
    addPermissionRoleSchema,
    patchPermissionRoleSchema,
    addPermissionUserSchema,
    patchPermissionUserSchema,
    patchPermissionUserPasswordSchema,
} from '../../schemas/permissions.schema.js';

export type GetPermissionModulesQuery = z.infer<typeof getPermissionModulesQuerySchema>;

export type AddPermissionModuleRequest = z.infer<typeof addPermissionModuleSchema>;

export type PatchPermissionModuleRequest = z.infer<typeof patchPermissionModuleSchema>;

export type AddPermissionRoleRequest = z.infer<typeof addPermissionRoleSchema>;
export type PatchPermissionRoleRequest = z.infer<typeof patchPermissionRoleSchema>;

export type AddPermissionUserRequest = z.infer<typeof addPermissionUserSchema>;
export type PatchPermissionUserRequest = z.infer<typeof patchPermissionUserSchema>;
export type PatchPermissionUserPasswordRequest = z.infer<typeof patchPermissionUserPasswordSchema>;
