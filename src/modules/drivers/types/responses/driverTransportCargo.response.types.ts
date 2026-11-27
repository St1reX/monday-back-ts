export type DriverTransportCargoResponse = {
    kind: 'pallet' | 'order_item' | 'shortage';
    id: number;
    name: string | null;
    skuCode: string | null;
    quantity: number;
    orderId: number | null;
    weightKg: number | null;
};

export type DriverCargoOrderResponse = { id: number; name: string | null; department: { id: number; name: string } };
export type DriverCargoLaserResponse = {
    id: number;
    name: string;
    productionSiteId: number | null;
    productionSiteName: string | null;
};
export type DriverCargoDepartmentResponse = { id: number; name: string };
