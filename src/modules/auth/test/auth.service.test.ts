import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { AuthService } from '../auth.service.js';
import type { AuthRepository, UserWithAccess } from '../repository/auth.repository.js';
import { authSocketEvents } from '../sockets/authSocketEvents.const.js';

// Repozytorium powstaje przy imporcie serwisu, więc podmieniamy jego moduł przed załadowaniem.
const repository = vi.hoisted(() => ({
    findUserById: vi.fn<AuthRepository['findUserById']>(),
    findUserByUsername: vi.fn<AuthRepository['findUserByUsername']>(),
    findUserIdByUsername: vi.fn<AuthRepository['findUserIdByUsername']>(),
    createUser: vi.fn<AuthRepository['createUser']>(),
    updatePasswordHash: vi.fn<AuthRepository['updatePasswordHash']>(),
    invalidateUserSessions: vi.fn<AuthRepository['invalidateUserSessions']>(),
    invalidateAllSessions: vi.fn<AuthRepository['invalidateAllSessions']>(),
    findSessionUsersByIds: vi.fn<AuthRepository['findSessionUsersByIds']>(),
}));

const passwords = vi.hoisted(() => ({
    hash: vi.fn<(password: string, rounds: number) => Promise<string>>(),
    compare: vi.fn<(password: string, hash: string) => Promise<boolean>>(),
}));

const sockets = vi.hoisted(() => {
    const room = { disconnectSockets: vi.fn<(close: boolean) => void>() };
    const server = {
        fetchSockets: vi.fn<() => Promise<Array<{ data: { user?: Pick<AppUser, 'id' | 'accessVersion'> } }>>>(),
        in: vi.fn<(roomName: string) => typeof room>(),
        disconnectSockets: vi.fn<(close: boolean) => void>(),
    };

    return {
        available: true,
        room,
        server,
        client: {
            getServer: () => server,
            broadcastToRooms: vi.fn<(roomName: string, event: string) => void>(),
            broadcastToAll: vi.fn<(event: string) => void>(),
        },
    };
});

const logger = vi.hoisted(() => ({ info: vi.fn() }));

vi.mock('../repository/auth.repository.js', () => ({
    AuthRepository: class {
        findUserById = repository.findUserById;
        findUserByUsername = repository.findUserByUsername;
        findUserIdByUsername = repository.findUserIdByUsername;
        createUser = repository.createUser;
        updatePasswordHash = repository.updatePasswordHash;
        invalidateUserSessions = repository.invalidateUserSessions;
        invalidateAllSessions = repository.invalidateAllSessions;
        findSessionUsersByIds = repository.findSessionUsersByIds;
    },
}));

vi.mock('bcrypt', () => ({ default: passwords }));
vi.mock('../../../sockets/socketClientInstance.js', () => ({
    // Getter pozwala sprawdzić również działanie serwisu przed inicjalizacją socketów.
    get socketClient() {
        return sockets.available ? sockets.client : null;
    },
}));
vi.mock('../../../config/logger/appLogger.js', () => ({ appLogger: logger }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

function makeUser(overrides: Partial<UserWithAccess> = {}): UserWithAccess {
    const date = new Date('2026-01-01T10:00:00.000Z');

    return {
        id: 1,
        username: 'jan',
        passwordHash: 'stored-password-hash',
        accessVersion: 3,
        roleId: 2,
        department: null,
        avatar: '/avatar.png',
        createdAt: date,
        departmentAccesses: [{
            userId: 1,
            departmentId: 4,
            createdAt: date,
            updatedAt: date,
            department: { id: 4, slug: 'production', name: 'Produkcja' },
        }],
        role: {
            id: 2,
            slug: 'operator',
            name: 'Operator',
            description: null,
            createdAt: date,
            updatedAt: date,
            moduleAccesses: [{
                id: 5,
                roleId: 2,
                moduleId: 6,
                accessLevel: 'write',
                createdAt: date,
                updatedAt: date,
                module: { id: 6, slug: 'products', name: 'Produkty' },
            }],
        },
        ...overrides,
    };
}

const service = new AuthService();
const credentials = { username: 'jan', password: 'TestPassword123!' };
const passwordChange = { currentPassword: 'OldPassword123!', newPassword: 'NewPassword123!' };

beforeEach(() => {
    vi.resetAllMocks();
    sockets.available = true;
    sockets.server.in.mockReturnValue(sockets.room);
    sockets.server.fetchSockets.mockResolvedValue([]);
    repository.findUserById.mockResolvedValue(makeUser());
    repository.findUserByUsername.mockResolvedValue(makeUser());
    repository.findUserIdByUsername.mockResolvedValue(null);
    repository.createUser.mockImplementation(async (data) => makeUser(data));
    repository.invalidateUserSessions.mockResolvedValue(true);
    passwords.hash.mockResolvedValue('new-password-hash');
    passwords.compare.mockResolvedValue(true);
});

describe('AuthService', () => {
    describe('getUser', () => {
        it('zwraca dane z rolą i dostępami, bez hasha oraz pól bazodanowych', async () => {
            const result = await service.getUser(1);

            expect(result).toEqual({
                id: 1,
                username: 'jan',
                avatar: '/avatar.png',
                accessVersion: 3,
                role: { id: 2, slug: 'operator', name: 'Operator' },
                access: {
                    departments: [{ departmentId: 4, departmentSlug: 'production', departmentName: 'Produkcja' }],
                    modules: [{ moduleId: 6, moduleSlug: 'products', moduleName: 'Produkty', accessLevel: 'write' }],
                },
            });
            expect(repository.findUserById).toHaveBeenCalledExactlyOnceWith(1);
        });

        it('obsługuje użytkownika bez roli i dostępów', async () => {
            repository.findUserById.mockResolvedValue(makeUser({ roleId: null, role: null, departmentAccesses: [] }));

            await expect(service.getUser(1)).resolves.toMatchObject({
                role: null,
                access: { departments: [], modules: [] },
            });
        });

        it('zgłasza 404 dla nieistniejącego użytkownika', async () => {
            repository.findUserById.mockResolvedValue(null);
            const operation = service.getUser(123);

            await expect(operation).rejects.toBeInstanceOf(AppError);
            await expect(operation).rejects.toMatchObject({ name: ErrorNames.RESOURCE_NOT_FOUND, statusCode: 404 });
        });
    });

    describe('register', () => {
        it('hashuje hasło przed zapisem i zwraca użytkownika bez hasha', async () => {
            const result = await service.register(credentials);

            expect(repository.findUserIdByUsername).toHaveBeenCalledExactlyOnceWith(credentials.username);
            expect(passwords.hash).toHaveBeenCalledExactlyOnceWith(credentials.password, 10);
            expect(repository.createUser).toHaveBeenCalledExactlyOnceWith({
                username: credentials.username,
                passwordHash: 'new-password-hash',
            });
            expect(result).toMatchObject({ id: 1, username: credentials.username, accessVersion: 3 });
            expect(result).not.toHaveProperty('passwordHash');
        });

        it('odrzuca zajęty login bez hashowania i zapisu', async () => {
            repository.findUserIdByUsername.mockResolvedValue({ id: 2 });

            await expect(service.register(credentials)).rejects.toMatchObject({ name: ErrorNames.CONFLICT, statusCode: 409 });
            expect(passwords.hash).not.toHaveBeenCalled();
            expect(repository.createUser).not.toHaveBeenCalled();
        });

        it('nie zapisuje użytkownika po błędzie hashowania', async () => {
            const error = new Error('Błąd hashowania');
            passwords.hash.mockRejectedValue(error);

            await expect(service.register(credentials)).rejects.toBe(error);
            expect(repository.createUser).not.toHaveBeenCalled();
        });

        it('nie rozpoczyna hashowania ani zapisu po błędzie sprawdzania loginu', async () => {
            const error = new Error('Błąd odczytu');
            repository.findUserIdByUsername.mockRejectedValue(error);

            await expect(service.register(credentials)).rejects.toBe(error);
            expect(passwords.hash).not.toHaveBeenCalled();
            expect(repository.createUser).not.toHaveBeenCalled();
        });
    });

    describe('login', () => {
        it('sprawdza hasło względem zapisanego hasha i zwraca dane użytkownika', async () => {
            const result = await service.login(credentials);

            expect(repository.findUserByUsername).toHaveBeenCalledExactlyOnceWith(credentials.username);
            expect(passwords.compare).toHaveBeenCalledExactlyOnceWith(credentials.password, 'stored-password-hash');
            expect(result).toMatchObject({ id: 1, username: 'jan', role: { slug: 'operator' } });
            expect(result).not.toHaveProperty('passwordHash');
            expect(passwords.hash).not.toHaveBeenCalled();
        });

        it('odrzuca nieistniejący login bez porównywania hasła', async () => {
            repository.findUserByUsername.mockResolvedValue(null);

            await expect(service.login(credentials)).rejects.toMatchObject({
                name: ErrorNames.UNAUTHORIZED,
                statusCode: 401,
                message: 'Nieprawidłowy login lub hasło.',
            });
            expect(passwords.compare).not.toHaveBeenCalled();
        });

        it('dla błędnego hasła zwraca ten sam błąd co dla nieistniejącego loginu', async () => {
            passwords.compare.mockResolvedValue(false);

            await expect(service.login(credentials)).rejects.toMatchObject({
                name: ErrorNames.UNAUTHORIZED,
                statusCode: 401,
                message: 'Nieprawidłowy login lub hasło.',
            });
        });

        it('przekazuje błąd mechanizmu porównywania haseł', async () => {
            const error = new Error('Błąd porównywania hasła');
            passwords.compare.mockRejectedValue(error);

            await expect(service.login(credentials)).rejects.toBe(error);
        });

        it('nie sprawdza hasła po błędzie odczytu użytkownika', async () => {
            const error = new Error('Błąd odczytu użytkownika');
            repository.findUserByUsername.mockRejectedValue(error);

            await expect(service.login(credentials)).rejects.toBe(error);
            expect(passwords.compare).not.toHaveBeenCalled();
        });
    });

    describe('getCurrentUser', () => {
        it('zwraca aktualne dane dla zgodnej wersji sesji', async () => {
            repository.findUserById.mockResolvedValue(makeUser({ username: 'aktualny-login', accessVersion: 4 }));

            const result = await service.getCurrentUser(1, 4);

            expect(result).toMatchObject({ id: 1, username: 'aktualny-login', accessVersion: 4 });
            expect(result).not.toHaveProperty('passwordHash');
            expect(repository.findUserById).toHaveBeenCalledExactlyOnceWith(1);
        });

        it('odrzuca sesję usuniętego użytkownika', async () => {
            repository.findUserById.mockResolvedValue(null);

            await expect(service.getCurrentUser(1, 3)).rejects.toMatchObject({ name: ErrorNames.UNAUTHORIZED, statusCode: 401 });
        });

        it.each([2, 4])('odrzuca niezgodną wersję sesji %s', async (accessVersion) => {
            await expect(service.getCurrentUser(1, accessVersion))
                .rejects.toMatchObject({ name: ErrorNames.UNAUTHORIZED, statusCode: 401 });
        });
    });

    describe('changePassword', () => {
        it('po potwierdzeniu obecnego hasła zapisuje nowy hash', async () => {
            await expect(service.changePassword(1, passwordChange)).resolves.toBeUndefined();

            expect(passwords.compare).toHaveBeenCalledExactlyOnceWith(passwordChange.currentPassword, 'stored-password-hash');
            expect(passwords.hash).toHaveBeenCalledExactlyOnceWith(passwordChange.newPassword, 10);
            expect(repository.updatePasswordHash).toHaveBeenCalledExactlyOnceWith(1, 'new-password-hash');
        });

        it('odrzuca usuniętego użytkownika bez operacji na hasłach', async () => {
            repository.findUserById.mockResolvedValue(null);

            await expect(service.changePassword(1, passwordChange)).rejects.toMatchObject({ statusCode: 401 });
            expect(passwords.compare).not.toHaveBeenCalled();
            expect(passwords.hash).not.toHaveBeenCalled();
            expect(repository.updatePasswordHash).not.toHaveBeenCalled();
        });

        it('odrzuca błędne obecne hasło bez hashowania i zapisu nowego', async () => {
            passwords.compare.mockResolvedValue(false);

            await expect(service.changePassword(1, passwordChange)).rejects.toMatchObject({
                name: ErrorNames.UNAUTHORIZED,
                statusCode: 401,
                message: 'Obecne hasło jest nieprawidłowe.',
            });
            expect(passwords.hash).not.toHaveBeenCalled();
            expect(repository.updatePasswordHash).not.toHaveBeenCalled();
        });

        it('nie zapisuje hasła po błędzie hashowania', async () => {
            const error = new Error('Błąd hashowania');
            passwords.hash.mockRejectedValue(error);

            await expect(service.changePassword(1, passwordChange)).rejects.toBe(error);
            expect(repository.updatePasswordHash).not.toHaveBeenCalled();
        });

        it('nie hashuje ani nie zapisuje nowego hasła po błędzie porównywania obecnego', async () => {
            const error = new Error('Błąd porównywania hasła');
            passwords.compare.mockRejectedValue(error);

            await expect(service.changePassword(1, passwordChange)).rejects.toBe(error);
            expect(passwords.hash).not.toHaveBeenCalled();
            expect(repository.updatePasswordHash).not.toHaveBeenCalled();
        });

        it('nie zgłasza sukcesu, jeśli zapis hasła się nie powiedzie', async () => {
            const error = new Error('Błąd zapisu hasła');
            repository.updatePasswordHash.mockRejectedValue(error);

            await expect(service.changePassword(1, passwordChange)).rejects.toBe(error);
        });
    });

    describe('logoutUser', () => {
        it('unieważnia sesje i rozłącza wyłącznie sockety wskazanego użytkownika', async () => {
            await expect(service.logoutUser(1, 99)).resolves.toBeUndefined();

            expect(repository.invalidateUserSessions).toHaveBeenCalledExactlyOnceWith(1);
            expect(logger.info).toHaveBeenCalledWith(expect.any(String), { actorId: 99, userId: 1 });
            expect(sockets.client.broadcastToRooms).toHaveBeenCalledExactlyOnceWith('user:1', authSocketEvents.logout);
            expect(sockets.server.in).toHaveBeenCalledExactlyOnceWith('user:1');
            expect(sockets.room.disconnectSockets).toHaveBeenCalledExactlyOnceWith(true);
            expect(sockets.client.broadcastToAll).not.toHaveBeenCalled();
            expect(sockets.server.disconnectSockets).not.toHaveBeenCalled();
        });

        it('unieważnia sesje także bez zainicjalizowanego serwera socketów', async () => {
            sockets.available = false;

            await expect(service.logoutUser(1, 99)).resolves.toBeUndefined();
            expect(repository.invalidateUserSessions).toHaveBeenCalledExactlyOnceWith(1);
            expect(sockets.client.broadcastToRooms).not.toHaveBeenCalled();
            expect(sockets.server.in).not.toHaveBeenCalled();
        });

        it('zgłasza 404 dla nieistniejącego użytkownika bez wysyłania zdarzeń', async () => {
            repository.invalidateUserSessions.mockResolvedValue(false);

            await expect(service.logoutUser(1, 99)).rejects.toMatchObject({ name: ErrorNames.RESOURCE_NOT_FOUND, statusCode: 404 });
            expect(logger.info).not.toHaveBeenCalled();
            expect(sockets.client.broadcastToRooms).not.toHaveBeenCalled();
            expect(sockets.server.in).not.toHaveBeenCalled();
        });

        it('nie wysyła zdarzeń ani nie rozłącza socketów po błędzie unieważniania sesji', async () => {
            const error = new Error('Błąd unieważnienia sesji');
            repository.invalidateUserSessions.mockRejectedValue(error);

            await expect(service.logoutUser(1, 99)).rejects.toBe(error);
            expect(logger.info).not.toHaveBeenCalled();
            expect(sockets.client.broadcastToRooms).not.toHaveBeenCalled();
            expect(sockets.server.in).not.toHaveBeenCalled();
        });
    });

    describe('logoutAll', () => {
        it('unieważnia wszystkie sesje i rozłącza wszystkie sockety', async () => {
            await expect(service.logoutAll(99)).resolves.toBeUndefined();

            expect(repository.invalidateAllSessions).toHaveBeenCalledExactlyOnceWith();
            expect(logger.info).toHaveBeenCalledWith(expect.any(String), { actorId: 99 });
            expect(sockets.client.broadcastToAll).toHaveBeenCalledExactlyOnceWith(authSocketEvents.logout);
            expect(sockets.server.disconnectSockets).toHaveBeenCalledExactlyOnceWith(true);
            expect(sockets.client.broadcastToRooms).not.toHaveBeenCalled();
        });

        it('unieważnia wszystkie sesje także bez serwera socketów', async () => {
            sockets.available = false;

            await expect(service.logoutAll(99)).resolves.toBeUndefined();
            expect(repository.invalidateAllSessions).toHaveBeenCalledOnce();
            expect(sockets.client.broadcastToAll).not.toHaveBeenCalled();
            expect(sockets.server.disconnectSockets).not.toHaveBeenCalled();
        });

        it('nie rozsyła wylogowania po błędzie unieważniania sesji', async () => {
            const error = new Error('Błąd unieważnienia sesji');
            repository.invalidateAllSessions.mockRejectedValue(error);

            await expect(service.logoutAll(99)).rejects.toBe(error);
            expect(logger.info).not.toHaveBeenCalled();
            expect(sockets.client.broadcastToAll).not.toHaveBeenCalled();
            expect(sockets.server.disconnectSockets).not.toHaveBeenCalled();
        });
    });

    describe('getOnlineUsers', () => {
        it('zgłasza 503, jeśli serwer socketów nie został zainicjalizowany', async () => {
            sockets.available = false;

            await expect(service.getOnlineUsers()).rejects.toMatchObject({ statusCode: 503 });
            expect(repository.findSessionUsersByIds).not.toHaveBeenCalled();
        });

        it('zwraca pustą listę przy braku połączeń bez odczytu użytkowników z bazy', async () => {
            await expect(service.getOnlineUsers()).resolves.toEqual([]);
            expect(repository.findSessionUsersByIds).not.toHaveBeenCalled();
        });

        it('pomija połączenia bez użytkownika', async () => {
            sockets.server.fetchSockets.mockResolvedValue([{ data: {} }]);

            await expect(service.getOnlineUsers()).resolves.toEqual([]);
            expect(repository.findSessionUsersByIds).not.toHaveBeenCalled();
        });

        it('grupuje połączenia, pobiera unikalne ID i sortuje użytkowników według aktualnych loginów', async () => {
            sockets.server.fetchSockets.mockResolvedValue([
                { data: { user: { id: 1, accessVersion: 3 } } },
                { data: { user: { id: 2, accessVersion: 5 } } },
                { data: { user: { id: 1, accessVersion: 3 } } },
                { data: {} },
            ]);
            repository.findSessionUsersByIds.mockResolvedValue([
                { id: 1, username: 'żaneta', accessVersion: 3 },
                { id: 2, username: 'anna', accessVersion: 5 },
            ]);

            await expect(service.getOnlineUsers()).resolves.toEqual([
                { id: 2, username: 'anna', connectionsCount: 1 },
                { id: 1, username: 'żaneta', connectionsCount: 2 },
            ]);
            expect(repository.findSessionUsersByIds).toHaveBeenCalledExactlyOnceWith([1, 2]);
        });

        it('pomija usuniętych użytkowników i nieaktualne połączenia, także tego samego użytkownika', async () => {
            sockets.server.fetchSockets.mockResolvedValue([
                { data: { user: { id: 1, accessVersion: 2 } } },
                { data: { user: { id: 1, accessVersion: 3 } } },
                { data: { user: { id: 2, accessVersion: 1 } } },
                { data: { user: { id: 3, accessVersion: 1 } } },
            ]);
            repository.findSessionUsersByIds.mockResolvedValue([
                { id: 1, username: 'jan', accessVersion: 3 },
                { id: 2, username: 'anna', accessVersion: 2 },
            ]);

            await expect(service.getOnlineUsers()).resolves.toEqual([
                { id: 1, username: 'jan', connectionsCount: 1 },
            ]);
        });

        it('zwraca pustą listę, gdy wszystkie połączenia mają nieaktualne sesje', async () => {
            sockets.server.fetchSockets.mockResolvedValue([{ data: { user: { id: 1, accessVersion: 2 } } }]);
            repository.findSessionUsersByIds.mockResolvedValue([{ id: 1, username: 'jan', accessVersion: 3 }]);

            await expect(service.getOnlineUsers()).resolves.toEqual([]);
        });

        it('przekazuje błąd pobierania socketów bez odczytu użytkowników z bazy', async () => {
            const error = new Error('Błąd pobierania socketów');
            sockets.server.fetchSockets.mockRejectedValue(error);

            await expect(service.getOnlineUsers()).rejects.toBe(error);
            expect(repository.findSessionUsersByIds).not.toHaveBeenCalled();
        });

        it('przekazuje błąd odczytu aktualnych wersji sesji', async () => {
            const error = new Error('Błąd odczytu wersji sesji');
            sockets.server.fetchSockets.mockResolvedValue([{ data: { user: { id: 1, accessVersion: 3 } } }]);
            repository.findSessionUsersByIds.mockRejectedValue(error);

            await expect(service.getOnlineUsers()).rejects.toBe(error);
        });
    });
});
