import 'dotenv/config';
import readline from 'node:readline';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { moduleDefinitions } from '../../src/shared/constants/modules.js';

const administratorRole = {
    slug: 'administrator',
    name: 'Administrator',
    description: 'Pełny dostęp do systemu.',
};

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('Brakuje zmiennej środowiskowej DATABASE_URL.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function main(): Promise<void> {
    const moduleCount = Object.keys(moduleDefinitions).length;
    console.log(`Zostanie zsynchronizowanych ${moduleCount} modułów oraz pełny dostęp roli Administrator.`);

    if (!await confirm()) {
        console.log('Anulowano. Nie wprowadzono żadnych zmian.');
        return;
    }

    const result = await prisma.$transaction(async (transaction) => {
        const modules: { id: number }[] = [];
        for (const definition of Object.values(moduleDefinitions)) {
            const module = await transaction.appModule.upsert({
                where: { slug: definition.slug },
                create: { ...definition, active: true },
                update: { ...definition, active: true },
            });
            modules.push({ id: module.id });
        }
        const role = await transaction.appRole.upsert({
            where: { slug: administratorRole.slug },
            create: administratorRole,
            update: {},
        });

        await transaction.roleModuleAccess.deleteMany({ where: { roleId: role.id } });
        await transaction.roleModuleAccess.createMany({
            data: modules.map((module) => ({
                roleId: role.id,
                moduleId: module.id,
                accessLevel: 'manage',
            })),
        });
        await transaction.appUser.updateMany({
            where: { roleId: role.id },
            data: { accessVersion: { increment: 1 } },
        });

        return { roleName: role.name, moduleCount: modules.length };
    });

    console.log(`Gotowe. Rola ${result.roleName} ma manage w ${result.moduleCount} modułach.`);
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
