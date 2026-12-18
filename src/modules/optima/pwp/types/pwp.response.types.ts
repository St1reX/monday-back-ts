import type { OptimaBridgePwp, OptimaBridgePwpItem } from '@prisma/client';

export type PWPItemResponse = Pick<OptimaBridgePwpItem, 'productId' | 'skuCode' | 'model' | 'quantity'>;

export type PWPSummary = Pick<OptimaBridgePwp, 'id' | 'operationId' | 'kind' | 'state' | 'createdAt' | 'updatedAt' | 'finishedAt'>;

export type PWPResponse = PWPSummary & { items: PWPItemResponse[] };

export type PWPPageResponse = {
    items: (PWPSummary & Pick<OptimaBridgePwp, 'departmentSlugs'>)[];
    total: number;
    stats: { inProgress: number; completed: number; needsAttention: number };
    page: number;
    pageSize: number;
};
