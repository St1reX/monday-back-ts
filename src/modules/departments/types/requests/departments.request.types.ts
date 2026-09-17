import type { z } from 'zod';
import type {
    addDepartmentSchema,
    getDepartmentsQuerySchema,
    patchDepartmentSchema,
} from '../../schemas/departments.schema.js';

export type GetDepartmentsQuery = z.infer<typeof getDepartmentsQuerySchema>;

export type AddDepartmentRequest = z.infer<typeof addDepartmentSchema>;

export type PatchDepartmentRequest = z.infer<typeof patchDepartmentSchema>;
