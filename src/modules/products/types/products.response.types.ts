export type ProductDepartmentResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
};

export type ProductAssigneeResponse = {
    id: number;
    username: string;
    avatar: string | null;
};

export type ProductStatsResponse = {
    totalFromShortages: number;
    totalFromWholesale: number;
};

export type ProductResponse = {
    id: number;
    departmentId: number;
    skuCode: string;
    model: string;
    manualDimensions: string | null;
    heightCm: number | null;
    lengthCm: number | null;
    widthCm: number | null;
    warehousePosition: string | null;
    moq: number | null;
    minStock: number | null;
    maxStock: number | null;
    thumbnailPath: string | null;
    imagePath: string | null;
    weightKg: number | null;
    assignedToId: number | null;
    isSs: boolean;
    department: ProductDepartmentResponse;
    assignedTo: ProductAssigneeResponse | null;
    stats: ProductStatsResponse | null;
    createdAt: string;
    updatedAt: string;
};

export type ProductAssignmentResponse = {
    productId: number;
    assignedTo: ProductAssigneeResponse | null;
};

export type DeleteProductResponse = {
    message: string;
};
