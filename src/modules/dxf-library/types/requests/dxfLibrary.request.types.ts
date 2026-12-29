import type { z } from 'zod';
import type { dxfLibraryFileSchema } from '../../schemas/dxfLibrary.schema.js';

export type DxfLibraryFileRequest = z.infer<typeof dxfLibraryFileSchema>;
