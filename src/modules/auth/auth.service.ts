import bcrypt from 'bcrypt';

import { authSocketEvents } from './sockets/authSocketEvents.const.js';
import { socketClient } from '../../sockets/socketClientInstance.js';
import { appLogger } from '../../config/logger/appLogger.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { toAppUser } from './mappers/appUser.mapper.js';
import { AuthRepository } from './repository/auth.repository.js';
import type { AppUser } from '../../types/appUser.types.js';
import type { ChangePasswordInput, LoginInput, RegisterInput } from './types/auth.types.js';
import type { OnlineUserResponse } from './types/auth.response.types.js';
import type { SocketData } from '../../sockets/types/socket.types.js';
import { userRoom } from '../../sockets/socketRooms.js';

const passwordSaltRounds = 10;
const authRepository = new AuthRepository();

export class AuthService {
    /** Zwraca dane użytkownika z rolą i dostępami, bez hasha hasła; brak użytkownika zgłasza jako błąd. */
    async getUser(userId: number): Promise<AppUser> {
        const user = await authRepository.findUserById(userId);
        if (!user) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Użytkownik nie istnieje.');
        }

        return toAppUser(user);
    }

    /**
     * Unieważnia wszystkie sesje wskazanego użytkownika przez zwiększenie accessVersion i zapisuje operację w logu.
     * Jeśli serwer socketów jest dostępny, wysyła żądanie wylogowania i rozłącza połączenia użytkownika.
     */
    async logoutUser(userId: number, actorId: number): Promise<void> {
        const userExists = await authRepository.invalidateUserSessions(userId);
        if (!userExists) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Użytkownik nie istnieje.');
        }

        appLogger.info('Administrator invalidated user sessions', { actorId, userId });
        const room = userRoom(userId);
        socketClient?.broadcastToRooms(room, authSocketEvents.logout);
        socketClient?.getServer().in(room).disconnectSockets(true);
    }

    /**
     * Zwraca użytkowników z połączeniami socketowymi o aktualnej accessVersion, wraz z liczbą połączeń, według loginu.
     * Zgłasza niedostępność listy, jeśli serwer socketów nie został zainicjalizowany.
     */
    async getOnlineUsers(): Promise<OnlineUserResponse[]> {
        if (!socketClient) {
            throw new AppError(
                ErrorNames.INTERNAL_SERVER_ERROR,
                503,
                'Lista użytkowników online jest niedostępna.',
            );
        }

        const sockets = await socketClient.getServer().fetchSockets();
        const sessionUsers = sockets.flatMap((socket) => {
            const user = (socket.data as SocketData).user;
            return user ? [user] : [];
        });
        if (sessionUsers.length === 0) return [];

        const users = await authRepository.findSessionUsersByIds([
            ...new Set(sessionUsers.map((user) => user.id)),
        ]);
        const currentUsers = new Map(users.map((user) => [user.id, user]));
        const onlineUsers = new Map<number, OnlineUserResponse>();

        for (const sessionUser of sessionUsers) {
            const user = currentUsers.get(sessionUser.id);
            if (!user || user.accessVersion !== sessionUser.accessVersion) continue;

            const onlineUser = onlineUsers.get(user.id);
            if (onlineUser) {
                onlineUser.connectionsCount += 1;
            } else {
                onlineUsers.set(user.id, {
                    id: user.id,
                    username: user.username,
                    connectionsCount: 1,
                });
            }
        }

        return [...onlineUsers.values()].sort((first, second) =>
            first.username.localeCompare(second.username, 'pl'),
        );
    }

    /** Unieważnia sesje wszystkich użytkowników, loguje operację i, jeśli dostępne, rozłącza wszystkie sockety. */
    async logoutAll(actorId: number): Promise<void> {
        await authRepository.invalidateAllSessions();
        appLogger.info('Administrator invalidated all user sessions', { actorId });
        socketClient?.broadcastToAll(authSocketEvents.logout);
        socketClient?.getServer().disconnectSockets(true);
    }

    /** Tworzy użytkownika z unikalnym loginem i hasłem zahashowanym przez bcrypt; zwraca dane bez hasha. */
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

    /** Weryfikuje login i hasło przez bcrypt oraz zwraca dane z dostępami; sesję ustanawia kod wywołujący. */
    async login(input: LoginInput): Promise<AppUser> {
        const user = await authRepository.findUserByUsername(input.username);

        if (!user) {
            throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Nieprawidłowy login lub hasło.');
        }

        const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
        if (!passwordMatches) {
            throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Nieprawidłowy login lub hasło.');
        }

        return toAppUser(user);
    }

    /** Zwraca aktualne dane z dostępami; odrzuca sesję usuniętego użytkownika lub z nieaktualną accessVersion. */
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

    /** Po sprawdzeniu obecnego hasła zapisuje nowy hash bcrypt i zwiększa accessVersion, unieważniając sesje. */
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
            throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Obecne hasło jest nieprawidłowe.');
        }

        const passwordHash = await bcrypt.hash(input.newPassword, passwordSaltRounds);
        await authRepository.updatePasswordHash(userId, passwordHash);
    }
}
