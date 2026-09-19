export type DeleteWarehouseItemResponse = {
    message: string;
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
