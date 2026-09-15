export type WarehouseImportedItem = {
    skuCode: string;
    quantity: number;
    sortOrder: number;
    sourceRows: number[];
    department: string | null;
    model: string | null;
};

export type WarehouseOrderImportIssue = {
    row: number | null;
    field: 'file' | 'sku' | 'quantity' | 'department' | 'model';
    message: string;
};

export type WarehouseOrderImportValidation = {
    valid: boolean;
    itemsCount: number;
    resolvedItemsCount: number;
    newProducts: Array<{ skuCode: string; model: string; department: string }>;
    issues: WarehouseOrderImportIssue[];
    items: WarehouseImportedItem[];
    productIds: Map<string, number>;
    departmentIds: Map<string, number>;
};

export type WarehouseOrderImportValidationResponse = Omit<
    WarehouseOrderImportValidation,
    'items' | 'productIds' | 'departmentIds'
>;
