import type { OrderContractorCourier } from '@prisma/client';

export const contractorCouriers = {
    gls: 'gls',
    inpost: 'inpost',
} as const satisfies Record<OrderContractorCourier, OrderContractorCourier>;

export const contractorCourierLabels = {
    gls: 'GLS',
    inpost: 'InPost',
} as const satisfies Record<OrderContractorCourier, string>;

export const contractorCourierValues = Object.values(contractorCouriers) as [
    OrderContractorCourier,
    ...OrderContractorCourier[],
];

export type ContractorCourierOption = {
    value: OrderContractorCourier;
    label: string;
};

export const contractorCourierOptions = contractorCourierValues.map((courier) => ({
    value: courier,
    label: contractorCourierLabels[courier],
})) satisfies ContractorCourierOption[];
