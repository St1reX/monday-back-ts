import bcrypt from 'bcrypt';
import { socketClient } from '../../sockets/socketClientInstance.js';
import { appLogger } from '../../config/logger/appLogger.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { toAppUser } from './mappers/appUser.mapper.js';
import { AuthRepository } from './repository/auth.repository.js';
import type { AppUser } from '../../types/appUser.types.js';
import type { ChangePasswordInput, LoginInput, RegisterInput } from './types/auth.types.js';

const passwordSaltRounds = 10;
const authRepository = new AuthRepository();

export class AuthService {
    async logoutAll(actorId: number): Promise<void> {
        await authRepository.invalidateAllSessions();
        appLogger.info('Administrator invalidated all user sessions', { actorId });
        socketClient?.broadcastToAll('auth:logout');
        socketClient?.getServer().disconnectSockets(true);
    }

    async register(input: RegisterInput): Promise<AppUser> {
        const existingUser = await authRepository.findUserIdByUsername(input.username);

        if (existingUser) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Użytkownik o takiej nazwie już istnieje.',
            );
        }

        const passwordHash = await bcrypt.hash(input.password, passwordSaltRounds);
        const user = await authRepository.createUser({
            username: input.username,
            passwordHash,
        });

        return toAppUser(user);
    }

    async login(input: LoginInput): Promise<AppUser> {
        const user = await authRepository.findUserByUsername(input.username);

        if (!user) {
            throw new AppError(
                ErrorNames.UNAUTHORIZED,
                401,
                'Nieprawidłowy login lub hasło.',
            );
        }

        const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
        if (!passwordMatches) {
            throw new AppError(
                ErrorNames.UNAUTHORIZED,
                401,
                'Nieprawidłowy login lub hasło.',
            );
        }

        return toAppUser(user);
    }

    async getCurrentUser(userId: number, accessVersion: number): Promise<AppUser> {
        const user = await authRepository.findUserById(userId);

        if (!user || user.accessVersion !== accessVersion) {
            throw new AppError(
                ErrorNames.UNAUTHORIZED,
                401,
                'Sesja jest nieaktualna. Zaloguj się ponownie.',
            );
        }

        return toAppUser(user);
    }

    async changePassword(userId: number, input: ChangePasswordInput): Promise<void> {
        const user = await authRepository.findUserById(userId);

        if (!user) {
            throw new AppError(
                ErrorNames.UNAUTHORIZED,
                401,
                'Sesja jest nieaktualna. Zaloguj się ponownie.',
            );
        }

        const passwordMatches = await bcrypt.compare(input.currentPassword, user.passwordHash);
        if (!passwordMatches) {
            throw new AppError(
                ErrorNames.UNAUTHORIZED,
                401,
                'Obecne hasło jest nieprawidłowe.',
            );
        }

        const passwordHash = await bcrypt.hash(input.newPassword, passwordSaltRounds);
        await authRepository.updatePasswordHash(userId, passwordHash);
    }
}
