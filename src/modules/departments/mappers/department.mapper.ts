import type { Department } from '@prisma/client';
import type { DepartmentResponse } from '../types/departments.response.types.js';

export function toDepartmentResponse(department: Department): DepartmentResponse {
    return {
        id: department.id,
        slug: department.slug,
        name: department.name,
        shortcut: department.shortcut,
        active: department.active === 1,
        createdAt: department.createdAt.toISOString(),
        updatedAt: department.updatedAt.toISOString(),
    };
}
