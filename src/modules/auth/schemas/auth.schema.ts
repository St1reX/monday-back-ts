import { z } from 'zod';
import { passwordSchema } from '../../../shared/schemas/common.schema.js';

export const authCredentialsSchema = z.object({
    username: z.string().trim().min(1, 'Username is required'),
    password: passwordSchema,
});

export const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
});
