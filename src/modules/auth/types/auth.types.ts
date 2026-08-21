import type { AppUser } from '../../../types/appUser.types.js';
import type { z } from 'zod';
import type { authCredentialsSchema } from '../schemas/auth.schema.js';

export type LoginInput = z.infer<typeof authCredentialsSchema>;

export type RegisterInput = LoginInput;

export type CreateUserData = {
    username: string;
    passwordHash: string;
};

export type AuthUserResponse = {
    user: AppUser;
};

export type AuthSuccessResponse = {
    success: true;
};
