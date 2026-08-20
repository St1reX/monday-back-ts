import { z } from 'zod';

export const laserIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const addLaserSchema = z.object({
    name: z.string().trim().min(1),
    description: z.string().trim().min(1).nullable().optional(),
    active: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).optional(),
});

export const patchLaserSchema = addLaserSchema.partial();
