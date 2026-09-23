import type { PrintSize } from '@prisma/client';
import type { StatusResponse } from '../../../statuses/types/responses/statuses.response.types.js';

export type PrintProductionSiteResponse = {
    id: number;
    slug: string;
    name: string;
    clientsCount: number;
};

export type PrintWarehouseResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
    street: string | null;
    buildingNumber: string | null;
    city: string | null;
    postalCode: string | null;
    countryCode: string;
    active: boolean;
    clientsCount: number;
};

export type PrintClientResponse = {
    id: number;
    name: string;
    apiKey: string;
    active: boolean;
    productionSite: {
        id: number;
        slug: string;
        name: string;
    } | null;
    warehouse: {
        id: number;
        slug: string;
        name: string;
        shortcut: string | null;
        street: string | null;
        buildingNumber: string | null;
        city: string | null;
        postalCode: string | null;
        countryCode: string;
        active: boolean;
    } | null;
    jobsCount: number;
    pendingCount: number;
    claimedCount: number;
    completedCount: number;
    failedCount: number;
    createdAt: string;
    updatedAt: string;
};

export type PrintJobResponse = {
    id: number;
    printClientId: number;
    printClientName: string;
    printClientProductionSiteName: string | null;
    printClientWarehouseName: string | null;
    skuCode: string | null;
    productName: string | null;
    quantity: number | null;
    isColor: boolean;
    printSize: PrintSize;
    filePath: string | null;
    status: StatusResponse;
    claimedAt: string | null;
    completedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export type PrintJobsPageResponse = {
    items: PrintJobResponse[];
    total: number;
    page: number;
    pageSize: number;
    summary: {
        pending: number;
        claimed: number;
        completedToday: number;
    };
};

export type ClaimPrintJobsResponse = {
    client: {
        id: number;
        name: string;
        productionSite: string | null;
        productionSiteSlug: string | null;
        warehouse: string | null;
        warehouseSlug: string | null;
    };
    count: number;
    jobs: PrintJobResponse[];
};

export type PrintJobActionResponse = {
    message: string;
};
