import type { z } from 'zod';
import type { assignDxfLibraryFileSchema, dxfLibraryFileSchema } from '../../schemas/dxfLibrary.schema.js';

export type DxfLibraryFileRequest = z.infer<typeof dxfLibraryFileSchema>;
export type AssignDxfLibraryFileRequest = z.infer<typeof assignDxfLibraryFileSchema>;
