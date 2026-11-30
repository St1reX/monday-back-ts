export type OptimaBridgePwpRequest = {
    warehouseCode: string;
    items: { sku: string; quantity: number }[];
};
