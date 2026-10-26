import 'dotenv/config';
import readline from 'node:readline';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

type Role = {
    id: number;
    slug: string;
    name: string;
};

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('Brakuje zmiennej środowiskowej DATABASE_URL.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
const requestedRoleSlug = getRequestedRoleSlug(process.argv.slice(2));

async function main(): Promise<void> {
    const roles = await prisma.appRole.findMany({
        select: { id: true, slug: true, name: true },
        orderBy: { name: 'asc' },
    });

    if (roles.length === 0) {
        throw new Error('Nie znaleziono żadnych ról.');
    }

    const role = requestedRoleSlug
        ? findRoleBySlug(roles, requestedRoleSlug)
        : await selectRole(roles);

    if (!role) {
        throw new Error(`Nie znaleziono roli o slug: ${requestedRoleSlug}`);
    }

    console.log(`\nWybrana rola: ${role.name} (${role.slug})`);
    console.log('Zostaną usunięte jej obecne uprawnienia, a następnie otrzyma manage do wszystkich aktywnych modułów.');

    const confirmed = await confirm();
    if (!confirmed) {
        console.log('Anulowano. Nie wprowadzono żadnych zmian.');
        return;
    }

    const result = await prisma.$transaction(async (transaction) => {
        const [currentRole, modules] = await Promise.all([
            transaction.appRole.findUnique({
                where: { id: role.id },
                select: { id: true, slug: true, name: true },
            }),
            transaction.appModule.findMany({
                where: { active: true },
                select: { id: true },
            }),
        ]);

        if (!currentRole) {
            throw new Error('Wybrana rola została usunięta przed zapisaniem zmian.');
        }

        await transaction.roleModuleAccess.deleteMany({ where: { roleId: currentRole.id } });

        await Promise.all([
            transaction.roleModuleAccess.createMany({
                data: modules.map((module) => ({
                    roleId: currentRole.id,
                    moduleId: module.id,
                    accessLevel: 'manage',
                })),
            }),
            transaction.appUser.updateMany({
                where: { roleId: currentRole.id },
                data: { accessVersion: { increment: 1 } },
            }),
        ]);

        return { role: currentRole, modules: modules.length };
    });

    console.log(`\nGotowe. Rola ${result.role.name} ma manage w ${result.modules} aktywnych modułach.`);
    console.log('Dotychczasowe sesje użytkowników z tą rolą zostały unieważnione.');
}

function getRequestedRoleSlug(argumentsList: string[]): string | undefined {
    const roleArgument = argumentsList.find((argument) => argument.startsWith('--role='));
    if (roleArgument) {
        return roleArgument.slice('--role='.length).trim() || undefined;
    }

    const roleIndex = argumentsList.indexOf('--role');
    if (roleIndex === -1) return undefined;

    const roleSlug = argumentsList[roleIndex + 1]?.trim();
    if (!roleSlug) {
        throw new Error('Podaj slug roli po --role, np. --role administrator.');
    }

    return roleSlug;
}

function findRoleBySlug(roles: Role[], slug: string): Role | undefined {
    return roles.find((role) => role.slug === slug);
}

async function selectRole(roles: Role[]): Promise<Role> {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
        throw new Error('Wybór interaktywny wymaga terminala. Użyj --role <slug>.');
    }

    let selectedIndex = 0;

    return new Promise<Role>((resolve, reject) => {
        readline.emitKeypressEvents(process.stdin);
        process.stdin.setRawMode(true);

        const render = () => {
            const maxVisibleRoles = Math.max(5, (process.stdout.rows || 20) - 7);
            const firstVisibleIndex = Math.max(
                0,
                Math.min(selectedIndex - Math.floor(maxVisibleRoles / 2), roles.length - maxVisibleRoles),
            );
            const visibleRoles = roles.slice(firstVisibleIndex, firstVisibleIndex + maxVisibleRoles);

            process.stdout.write('\u001B[2J\u001B[H');
            console.log('\u001B[1mNadaj pełne uprawnienia roli\u001B[0m');
            console.log(`Wybierz rolę (${selectedIndex + 1}/${roles.length})`);
            console.log('↑/↓ — wybór, Enter — zatwierdź, Esc — anuluj\n');

            visibleRoles.forEach((role, visibleIndex) => {
                const roleIndex = firstVisibleIndex + visibleIndex;
                const marker = roleIndex === selectedIndex ? '\u001B[36m❯\u001B[0m' : ' ';
                const label = `${role.name} (${role.slug})`;
                const roleLabel = roleIndex === selectedIndex ? `\u001B[1m${label}\u001B[0m` : label;
                console.log(`${marker} ${roleLabel}`);
            });
        };

        const cleanup = () => {
            process.stdin.setRawMode(false);
            process.stdin.off('keypress', onKeypress);
        };

        const onKeypress = (_input: string, key: readline.Key) => {
            if (key.name === 'up') {
                selectedIndex = selectedIndex === 0 ? roles.length - 1 : selectedIndex - 1;
                render();
                return;
            }

            if (key.name === 'down') {
                selectedIndex = selectedIndex === roles.length - 1 ? 0 : selectedIndex + 1;
                render();
                return;
            }

            if (key.name === 'return') {
                cleanup();
                process.stdout.write('\u001B[2J\u001B[H');
                resolve(roles[selectedIndex]!);
                return;
            }

            if (key.name === 'escape' || (key.ctrl && key.name === 'c')) {
                cleanup();
                reject(new Error('Anulowano wybór roli.'));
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
