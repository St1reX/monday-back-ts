import type { OptimaBridgePwp, OptimaBridgePwpItem } from '@prisma/client';

export type PWPItemResponse = Pick<OptimaBridgePwpItem, 'productId' | 'skuCode' | 'model' | 'quantity'>;

export type PWPResponse = Omit<OptimaBridgePwp, 'departmentSlugs'> & { items: PWPItemResponse[] };

export type PWPPageResponse = {
    items: OptimaBridgePwp[];
    total: number;
    page: number;
    pageSize: number;
};
