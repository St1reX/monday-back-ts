import { z } from 'zod';
import { positiveIntSchema } from '../../../shared/schemas/common.schema.js';

export function isLibraryEntryName(name: string): boolean {
    return name.length > 0 && !name.startsWith('.') && !/[\\:\x00-\x1f]|[. ]$/.test(name);
}

export const dxfLibraryFileSchema = z.object({
    path: z.string().refine(
        (value) => /\.dxf$/i.test(value) && value.split('/').every(isLibraryEntryName),
        'Podaj względną ścieżkę pliku DXF w bibliotece.',
    ),
});

export const assignDxfLibraryFileSchema = dxfLibraryFileSchema.extend({
    productId: positiveIntSchema,
});
