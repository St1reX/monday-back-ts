import type { OptimaBridgePwp } from '@prisma/client';

export type PWPResponse = Omit<OptimaBridgePwp, 'departmentSlugs'>;

export type PWPPageResponse = {
    items: OptimaBridgePwp[];
    total: number;
    page: number;
    pageSize: number;
};
