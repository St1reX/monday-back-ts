import type { LaserQueueItemSource } from '../../constants/lasers.const.js';
import type { MachineType } from '@prisma/client';
import type { LocationResponse } from '../../../locations/types/responses/locations.response.types.js';

export type MachineResponse = {
    id: number;
    type: MachineType;
    name: string;
    productionSiteId: number | null;
    productionSite: LocationResponse | null;
    description: string | null;
    color: string | null;
    active: boolean;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
};

export type DeleteMachineResponse = {
    message: string;
};


export type LaserQueueProductResponse = {
    id: number | null;
    skuCode: string | null;
    model: string | null;
    manualDimensions: string | null;
    thumbnailPath: string | null;
    imagePath: string | null;
    dxfFiles: Array<{
        id: number;
        filePath: string;
            originalName: string | null;
        createdAt: string;
    }>;
    manufacturingFiles: Array<{
        id: number;
        filePath: string;
        originalName: string | null;
        createdAt: string;
    }>;
    productionElements: Array<{
        id: number;
        name: string;
        quantityPerProduct: number;
        dxfFilePath: string | null;
    }>;
};

export type LaserQueueDepartmentResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
    color: string | null;
};

export type LaserQueueWarehouseOrderResponse = {
    id: number;
    orderNumber: string;
    company: string | null;
    dateTo: string | null;
};

export type { LaserQueueItemSource };

export type LaserQueueItemResponse = {
    id: number;
    source: LaserQueueItemSource;
    product: LaserQueueProductResponse;
    department: LaserQueueDepartmentResponse;
    quantity: number;
    laserId: number | null;
    order: {
        id: number | null;
        name: string | null;
        dateTo: string | null;
    };
    warehouseOrder: LaserQueueWarehouseOrderResponse | null;
    sourceWarehouseOrderItemId: number | null;
    cutAt: string | null;
    updatedAt: string;
};
