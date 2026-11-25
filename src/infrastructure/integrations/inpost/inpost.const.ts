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
