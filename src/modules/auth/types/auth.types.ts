import type { AppUser } from './appUser.types.js';

export type LoginInput = {
    username: string;
    password: string;
};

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
