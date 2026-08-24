import type { WarehouseOrderItemResponse } from './warehouseOrders.response.types.js';

export type DeleteWarehouseErrorItemResponse = {
    message: string;
    item: WarehouseOrderItemResponse;
};

export type SendWarehouseErrorItemToDepartmentResponse = {
    item: WarehouseOrderItemResponse;
    departmentOrder: {
        id: number;
        orderNumber: string | null;
        department: string | null;
        departmentName: string | null;
    };
    createdDepartmentOrder: boolean;
};
