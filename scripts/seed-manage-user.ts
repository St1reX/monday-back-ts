import 'dotenv/config';
import readline from 'node:readline';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

type User = {
    id: number;
    username: string;
};

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('Brakuje zmiennej środowiskowej DATABASE_URL.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
const requestedUsername = getRequestedUsername(process.argv.slice(2));

async function main(): Promise<void> {
    const users = await prisma.appUser.findMany({
        select: { id: true, username: true },
        orderBy: { username: 'asc' },
    });

    if (users.length === 0) {
        throw new Error('Nie znaleziono żadnych użytkowników.');
    }

    const user = requestedUsername
        ? findUserByUsername(users, requestedUsername)
        : await selectUser(users);

    if (!user) {
        throw new Error(`Nie znaleziono użytkownika o nicku: ${requestedUsername}`);
    }

    console.log(`\nWybrany użytkownik: ${user.username}`);
    console.log('Zostaną usunięte jego obecne uprawnienia, a następnie otrzyma manage do wszystkich aktywnych działów i modułów.');

    const confirmed = await confirm();
    if (!confirmed) {
        console.log('Anulowano. Nie wprowadzono żadnych zmian.');
        return;
    }

    const result = await prisma.$transaction(async (transaction) => {
        const [currentUser, departments, modules] = await Promise.all([
            transaction.appUser.findUnique({
                where: { id: user.id },
                select: { id: true, username: true },
            }),
            transaction.department.findMany({
                where: { active: 1 },
                select: { id: true },
            }),
            transaction.appModule.findMany({
                where: { active: true },
                select: { id: true },
            }),
        ]);

        if (!currentUser) {
            throw new Error('Wybrany użytkownik został usunięty przed zapisaniem zmian.');
        }

        await transaction.userDepartmentAccess.deleteMany({ where: { userId: currentUser.id } });
        await transaction.userModuleAccess.deleteMany({ where: { userId: currentUser.id } });

        await Promise.all([
            transaction.userDepartmentAccess.createMany({
                data: departments.map((department) => ({
                    userId: currentUser.id,
                    departmentId: department.id,
                    accessLevel: 'manage',
                })),
            }),
            transaction.userModuleAccess.createMany({
                data: modules.map((module) => ({
                    userId: currentUser.id,
                    moduleId: module.id,
                    accessLevel: 'manage',
                })),
            }),
            transaction.appUser.update({
                where: { id: currentUser.id },
                data: { accessVersion: { increment: 1 } },
            }),
        ]);

        return { username: currentUser.username, departments: departments.length, modules: modules.length };
    });

    console.log(`\nGotowe. ${result.username} ma manage w ${result.departments} działach i ${result.modules} modułach.`);
    console.log('Dotychczasowe sesje użytkownika zostały unieważnione.');
}

function getRequestedUsername(argumentsList: string[]): string | undefined {
    const usernameArgument = argumentsList.find((argument) => argument.startsWith('--username='));
    if (usernameArgument) {
        return usernameArgument.slice('--username='.length).trim() || undefined;
    }

    const usernameIndex = argumentsList.indexOf('--username');
    if (usernameIndex === -1) return undefined;

    const username = argumentsList[usernameIndex + 1]?.trim();
    if (!username) {
        throw new Error('Podaj nick po --username, np. --username jan.kowalski.');
    }

    return username;
}

function findUserByUsername(users: User[], username: string): User | undefined {
    return users.find((user) => user.username === username);
}

async function selectUser(users: User[]): Promise<User> {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
        throw new Error('Wybór interaktywny wymaga terminala. Użyj --username <nick>.');
    }

    let selectedIndex = 0;

    return new Promise<User>((resolve, reject) => {
        readline.emitKeypressEvents(process.stdin);
        process.stdin.setRawMode(true);

        const render = () => {
            const maxVisibleUsers = Math.max(5, (process.stdout.rows || 20) - 7);
            const firstVisibleIndex = Math.max(
                0,
                Math.min(selectedIndex - Math.floor(maxVisibleUsers / 2), users.length - maxVisibleUsers),
            );
            const visibleUsers = users.slice(firstVisibleIndex, firstVisibleIndex + maxVisibleUsers);

            process.stdout.write('\u001B[2J\u001B[H');
            console.log('\u001B[1mNadaj pełne uprawnienia\u001B[0m');
            console.log(`Wybierz użytkownika (${selectedIndex + 1}/${users.length})`);
            console.log('↑/↓ — wybór, Enter — zatwierdź, Esc — anuluj\n');

            visibleUsers.forEach((user, visibleIndex) => {
                const userIndex = firstVisibleIndex + visibleIndex;
                const marker = userIndex === selectedIndex ? '\u001B[36m❯\u001B[0m' : ' ';
                const username = userIndex === selectedIndex ? `\u001B[1m${user.username}\u001B[0m` : user.username;
                console.log(`${marker} ${username}`);
            });
        };

        const cleanup = () => {
            process.stdin.setRawMode(false);
            process.stdin.off('keypress', onKeypress);
        };

        const onKeypress = (_input: string, key: readline.Key) => {
            if (key.name === 'up') {
                selectedIndex = selectedIndex === 0 ? users.length - 1 : selectedIndex - 1;
                render();
                return;
            }

            if (key.name === 'down') {
                selectedIndex = selectedIndex === users.length - 1 ? 0 : selectedIndex + 1;
                render();
                return;
            }

            if (key.name === 'return') {
                cleanup();
                process.stdout.write('\u001B[2J\u001B[H');
                resolve(users[selectedIndex]!);
                return;
            }

            if (key.name === 'escape' || (key.ctrl && key.name === 'c')) {
                cleanup();
                reject(new Error('Anulowano wybór użytkownika.'));
            }
        };

        process.stdin.on('keypress', onKeypress);
        render();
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
