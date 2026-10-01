export const inpostLabelFormats = {
    pdf: 'pdf',
    zpl: 'zpl',
    epl: 'epl',
} as const;

export type InpostLabelFormat = typeof inpostLabelFormats[keyof typeof inpostLabelFormats];
