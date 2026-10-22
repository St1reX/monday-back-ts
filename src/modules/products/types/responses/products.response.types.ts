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

export type ProductFileResponse = {
    id: number;
    filePath: string;
    originalName: string | null;
    mimeType?: string | null;
    createdAt: string;
};

export type ContainerResponse = {
    id: number;
    name: string;
    productsCount: number;
    createdAt: string;
    updatedAt: string;
};

export type ProductContainerResponse = {
    containerId: number;
    name: string;
    quantity: number;
};

export type ProductProductionElementResponse = {
    id: number;
    name: string;
    warehousePosition: string | null;
    currentStock: number | null;
    quantityPerProduct: number;
    dxfFilePath: string | null;
    dxfOriginalName: string | null;
};

export type ProductResponse = {
    id: number;
    departmentId: number;
    skuCode: string;
    model: string;
    manualDimensions: string | null;
    manufacturing: string | null;
    heightCm: number | null;
    lengthCm: number | null;
    widthCm: number | null;
    warehousePosition: string | null;
    moq: number | null;
    currentStock: number | null;
    minStock: number | null;
    maxStock: number | null;
    thumbnailPath: string | null;
    imagePath: string | null;
    weightKg: number | null;
    assignedToId: number | null;
    department: ProductDepartmentResponse;
    assignedTo: ProductAssigneeResponse | null;
    stats: ProductStatsResponse | null;
    dxfFiles: ProductFileResponse[];
    manufacturingFiles: ProductFileResponse[];
    containers: ProductContainerResponse[];
    productionElements: ProductProductionElementResponse[];
    createdAt: string;
    updatedAt: string;
};

export type ProductsPageResponse = {
    items: ProductResponse[];
    total: number;
    page: number;
    pageSize: number;
    summary: {
        withDxf: number;
        withAssignee: number;
        withoutPhoto: number;
    };
};

export type ProductAssignmentResponse = {
    productId: number;
    assignedTo: ProductAssigneeResponse | null;
};

export type DeleteProductResponse = {
    message: string;
};

export type DeleteProductFileResponse = {
    message: string;
};
