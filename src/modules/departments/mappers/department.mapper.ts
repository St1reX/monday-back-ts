import type { Department } from '@prisma/client';
import moment from '../../../shared/utils/formatDate.js';
import type { DepartmentResponse } from '../types/responses/departments.response.types.js';

export function toDepartmentResponse(
    department: Department,
): DepartmentResponse {
    return {
        id: department.id,
        slug: department.slug,
        name: department.name,
        shortcut: department.shortcut,
        active: department.active === 1,
        createdAt: moment(department.createdAt).toISOString(),
        updatedAt: moment(department.updatedAt).toISOString(),
    };
}
