import bcrypt from 'bcrypt';
import { prisma } from '../../config/prisma.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { toAppUser } from './mappers/appUser.mapper.js';
import { userAccessInclude } from './types/appUser.types.js';
import type { AppUser } from './types/appUser.types.js';
import type { LoginInput, RegisterInput } from './types/auth.types.js';

const passwordSaltRounds = 10;

export class AuthService {
    async register(input: RegisterInput): Promise<AppUser> {
        const existingUser = await prisma.appUser.findUnique({
            where: { username: input.username },
            select: { id: true },
        });

        if (existingUser) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Użytkownik o takiej nazwie już istnieje.',
            );
        }

        const passwordHash = await bcrypt.hash(input.password, passwordSaltRounds);
        const user = await prisma.appUser.create({
            data: {
                username: input.username,
                passwordHash,
                department: null,
            },
            include: userAccessInclude,
        });

        return toAppUser(user);
    }

    async login(input: LoginInput): Promise<AppUser> {
        const user = await prisma.appUser.findUnique({
            where: { username: input.username },
            include: userAccessInclude,
        });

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

    async getCurrentUser(userId: number): Promise<AppUser> {
        const user = await prisma.appUser.findUnique({
            where: { id: userId },
            include: userAccessInclude,
        });

        if (!user) {
            throw new AppError(
                ErrorNames.UNAUTHORIZED,
                401,
                'Sesja jest nieaktualna. Zaloguj się ponownie.',
            );
        }

        return toAppUser(user);
    }
}
