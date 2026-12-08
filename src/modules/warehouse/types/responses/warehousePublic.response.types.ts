import type { OrderContractorCourier } from '@prisma/client';
import type { PublicWarehouseItemReadiness } from '../../constants/warehouse.const.js';

export type PublicWarehouseOrderResponse = {
    orderNumber: string;
    company: string | null;
    orderType: string;
    isSmallOrder: boolean;
    isInternalOrder: boolean;
    noContainers: boolean;
    status: string;
    statusLabel: string;
    dateTo: string | null;
    readyAt: string | null;
    updatedAt: string;
    counts: {
        totalQuantity: number;
        readyQuantity: number;
        itemCount: number;
    };
    summary: {
        palletCount: number;
        readyPalletCount: number;
        packageCount: number;
        readyPackageCount: number;
    };
    items: Array<{
        skuCode: string;
        model: string;
        warehousePosition: string | null;
        departmentName: string | null;
        quantity: number;
        readiness: PublicWarehouseItemReadiness;
        palletName: string | null;
        packageName: string | null;
    }>;
    pallets: Array<{
        name: string;
        status: string;
        statusLabel: string;
        ready: boolean;
        totalWeightKg: number;
    }>;
    packages: Array<{
        name: string;
        status: string;
        statusLabel: string;
        ready: boolean;
        trackingNumber: string | null;
        labelProvider: OrderContractorCourier | null;
        hasLabel: boolean;
        totalWeightKg: number;
    }>;
};
