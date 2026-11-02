import { z } from 'zod';
import { passwordSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';

export const logoutUserParamsSchema = z.object({
    id: positiveIntSchema.max(2147483647),
});

export const authCredentialsSchema = z.object({
    username: z.string().trim().min(1, 'Username is required'),
    password: passwordSchema,
});

export const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
});
