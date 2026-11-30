import type { OptimaBridgePwp } from '@prisma/client';

export type PWPResponse = Omit<OptimaBridgePwp, 'departmentSlugs'>;
