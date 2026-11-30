export type DriverTransportCargoResponse = {
    kind: 'pallet' | 'order_item' | 'shortage';
    id: number;
    name: string | null;
    skuCode: string | null;
    quantity: number;
    orderId: number | null;
    weightKg: number | null;
};

export type DriverCargoOrderResponse = {
    id: number;
    name: string | null;
    company: string | null;
    dateTo: string | null;
    department: { id: number; name: string };
    warehouseOrder: { id: number; orderNumber: string; company: string | null; dateTo: string | null } | null;
    pallets: DriverTransportCargoResponse[];
};
export type DriverCargoDepartmentResponse = { id: number; name: string };
