import { OrderContractorCourier } from '@prisma/client';

export { OrderContractorCourier as contractorCouriers };

export const contractorCourierLabels = {
    gls: 'GLS',
    inpost: 'InPost',
} as const satisfies Record<OrderContractorCourier, string>;

export type ContractorCourierOption = {
    value: OrderContractorCourier;
    label: string;
};

export const contractorCourierOptions = Object.values(OrderContractorCourier).map((courier) => ({
    value: courier,
    label: contractorCourierLabels[courier],
})) satisfies ContractorCourierOption[];
