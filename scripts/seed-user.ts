import 'dotenv/config';
import bcrypt from 'bcrypt';
import readline from 'node:readline';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const administratorRoleSlug = 'administrator';
const databaseUrl = process.env.DATABASE_URL;
const input = getInput(process.argv.slice(2));

if (!databaseUrl) {
    throw new Error('Brakuje zmiennej środowiskowej DATABASE_URL.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function main(): Promise<void> {
    const [role, existingUser, departments] = await Promise.all([
        prisma.appRole.findUnique({ where: { slug: input.roleSlug }, select: { id: true, slug: true, name: true } }),
        prisma.appUser.findUnique({ where: { username: input.username }, select: { id: true } }),
        prisma.department.findMany({ where: { active: 1 }, select: { id: true } }),
    ]);

    if (!role) {
        throw new Error(`Nie znaleziono roli o slug: ${input.roleSlug}. Najpierw uruchom seed:roles:privileges.`);
    }

    const grantsAllDepartments = role.slug === administratorRoleSlug;
    const action = existingUser ? 'zaktualizowany' : 'utworzony';
    console.log(`Użytkownik ${input.username} zostanie ${action} z rolą ${role.name}.`);
    if (grantsAllDepartments) console.log(`Otrzyma także dostęp do wszystkich ${departments.length} aktywnych działów.`);

    if (!await confirm()) {
        console.log('Anulowano. Nie wprowadzono żadnych zmian.');
        return;
    }

    const passwordHash = existingUser ? null : await getPasswordHash();

    await prisma.$transaction(async (transaction) => {
        const currentRole = await transaction.appRole.findUnique({
            where: { slug: input.roleSlug },
            select: { id: true, slug: true },
        });
        if (!currentRole) throw new Error('Wybrana rola została usunięta przed zapisaniem zmian.');

        const user = await transaction.appUser.findUnique({
            where: { username: input.username },
            select: { id: true },
        });
        const departmentAccesses = currentRole.slug === administratorRoleSlug
            ? {
                deleteMany: {},
                create: (await transaction.department.findMany({
                    where: { active: 1 },
                    select: { id: true },
                })).map((department) => ({ departmentId: department.id })),
            }
            : undefined;

        if (user) {
            await transaction.appUser.update({
                where: { id: user.id },
                data: {
                    roleId: currentRole.id,
                    accessVersion: { increment: 1 },
                    ...(departmentAccesses ? { departmentAccesses } : {}),
                },
            });
            return;
        }

        await transaction.appUser.create({
            data: {
                username: input.username,
                passwordHash: passwordHash!,
                roleId: currentRole.id,
                departmentAccesses: departmentAccesses ?? undefined,
            },
        });
    });

    console.log(`Gotowe. Użytkownik ${input.username} ma rolę ${role.name}.`);
}

function getInput(argumentsList: string[]): { username: string; roleSlug: string } {
    const username = getArgument(argumentsList, '--username');
    const roleSlug = getArgument(argumentsList, '--role');
    if (!username || !roleSlug) {
        throw new Error('Użycie: npm run seed:user -- --username <login> --role <slug-roli>.');
    }
    return { username, roleSlug };
}

function getArgument(argumentsList: string[], name: string): string | undefined {
    const inlineArgument = argumentsList.find((argument) => argument.startsWith(`${name}=`));
    if (inlineArgument) return inlineArgument.slice(name.length + 1).trim() || undefined;

    const argumentIndex = argumentsList.indexOf(name);
    if (argumentIndex === -1) return undefined;
    return argumentsList[argumentIndex + 1]?.trim() || undefined;
}

async function getPasswordHash(): Promise<string> {
    const password = process.env.SEED_USER_PASSWORD ?? await promptForPassword();
    if (password.length < 4) throw new Error('Hasło musi mieć co najmniej 4 znaki.');
    return bcrypt.hash(password, 10);
}

async function promptForPassword(): Promise<string> {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
        throw new Error('Dla nieinteraktywnego uruchomienia ustaw zmienną SEED_USER_PASSWORD.');
    }

    process.stdout.write('Hasło: ');
    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);

    return new Promise<string>((resolve, reject) => {
        let password = '';
        const cleanup = () => {
            process.stdin.setRawMode(false);
            process.stdin.off('keypress', onKeypress);
        };
        const onKeypress = (character: string, key: readline.Key) => {
            if (key.name === 'return') {
                cleanup();
                process.stdout.write('\n');
                resolve(password);
                return;
            }
            if (key.name === 'backspace') {
                password = password.slice(0, -1);
                return;
            }
            if (key.name === 'escape' || (key.ctrl && key.name === 'c')) {
                cleanup();
                reject(new Error('Anulowano podawanie hasła.'));
                return;
            }
            if (character && !key.ctrl && !key.meta) password += character;
        };
        process.stdin.on('keypress', onKeypress);
    });
}

async function confirm(): Promise<boolean> {
    const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise<string>((resolve) => {
        terminal.question('Wpisz TAK, aby kontynuować: ', resolve);
    });
    terminal.close();
    return answer.trim() === 'TAK';
}

main()
    .catch((error: unknown) => {
        console.error(`\nBłąd: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
