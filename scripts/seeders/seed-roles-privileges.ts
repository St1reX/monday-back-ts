import 'dotenv/config';
import readline from 'node:readline';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { moduleDefinitions, modules as moduleSlugs } from '../../src/shared/constants/modules.js';

const administratorRole = {
    slug: 'administrator',
    name: 'Administrator',
    description: 'Pełny dostęp do systemu.',
};

const driverRole = {
    slug: 'driver',
    name: 'Kierowca',
    description: 'Przyjmowanie, odbiór i dostawa transportów.',
};

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('Brakuje zmiennej środowiskowej DATABASE_URL.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function main(): Promise<void> {
    const moduleCount = Object.keys(moduleDefinitions).length;
    console.log(`Zostanie zsynchronizowanych ${moduleCount} modułów, pełny dostęp roli Administrator oraz dostęp Kierowcy do transportów.`);

    if (!await confirm()) {
        console.log('Anulowano. Nie wprowadzono żadnych zmian.');
        return;
    }

    const result = await prisma.$transaction(async (transaction) => {
        const modules: { id: number; slug: string }[] = [];
        for (const definition of Object.values(moduleDefinitions)) {
            const module = await transaction.appModule.upsert({
                where: { slug: definition.slug },
                create: { ...definition, active: true },
                update: { ...definition, active: true },
            });
            modules.push({ id: module.id, slug: module.slug });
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

        const driverModule = modules.find((module) => module.slug === moduleSlugs.drivers);
        if (!driverModule) throw new Error('Brakuje modułu drivers.');

        const driver = await transaction.appRole.upsert({
            where: { slug: driverRole.slug },
            create: driverRole,
            update: {},
        });
        await transaction.roleModuleAccess.upsert({
            where: { roleId_moduleId: { roleId: driver.id, moduleId: driverModule.id } },
            create: { roleId: driver.id, moduleId: driverModule.id, accessLevel: 'write' },
            update: { accessLevel: 'write' },
        });
        await transaction.appUser.updateMany({
            where: { roleId: driver.id },
            data: { accessVersion: { increment: 1 } },
        });

        return { roleName: role.name, moduleCount: modules.length };
    });

    console.log(`Gotowe. Rola ${result.roleName} ma manage w ${result.moduleCount} modułach.`);
    console.log('Rola Kierowca ma write w module drivers. Zarządzanie triggerami wymaga manage.');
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
