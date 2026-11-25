export const inpostFallbackDimensionsCm = {
    lengthCm: 175,
    widthCm: 85,
    heightCm: 15,
} as const;

export const inpostLabelFormats = {
    pdf: 'pdf',
    zpl: 'zpl',
    epl: 'epl',
} as const;

export type InpostLabelFormat = typeof inpostLabelFormats[keyof typeof inpostLabelFormats];

// Physical pickup or a later logistics stage; creation and cancellation are excluded.
export const inpostCarrierPickupStatuses: readonly string[] = [
    'collected_from_sender',
    'taken_by_courier',
    'adopted_at_source_branch',
    'sent_from_source_branch',
    'adopted_at_sorting_center',
    'out_for_delivery',
    'out_for_delivery_to_address',
    'ready_to_pickup',
    'delivered',
    'returned_to_sender',
];
