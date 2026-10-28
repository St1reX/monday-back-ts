import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { PrismaClient, Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const databaseUrl = process.env.DATABASE_URL;
const blockingMigration = '20261027120000_add_workflow_status_business_roles';
const require = createRequire(import.meta.url);
const prismaCliPath = join(dirname(require.resolve('prisma/package.json')), 'build', 'index.js');

if (!databaseUrl) {
    throw new Error('Brakuje zmiennej środowiskowej DATABASE_URL.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

type DepartmentSeed = {
    slug: string;
    name: string;
    shortcut: string;
    color: string;
};

type DepartmentStatusSeed = {
    departmentSlug: string;
    code: string;
    label: string;
    color: string;
    sortOrder: number;
    isTerminal: boolean;
};

const departments: readonly DepartmentSeed[] = [
    { slug: 'progi', name: 'Progi', shortcut: 'P', color: '#1e40af' },
    { slug: 'blotniki', name: 'Błotniki', shortcut: 'B', color: '#9d174d' },
    { slug: 'opaski', name: 'Opaski', shortcut: 'O', color: '#166534' },
    { slug: 'ss', name: 'SS', shortcut: 'SS', color: '#7c3aed' },
];

const departmentStatuses: readonly DepartmentStatusSeed[] = [
    { departmentSlug: 'progi', code: 'SHEETS', label: 'Arkusze', color: '#8b5cf6', sortOrder: 10, isTerminal: false },
    { departmentSlug: 'progi', code: 'CUTTING_IN_PROGRESS', label: 'W trakcie cięcia', color: '#2563eb', sortOrder: 20, isTerminal: false },
    { departmentSlug: 'progi', code: 'CUT', label: 'Wycięte', color: '#6b7280', sortOrder: 30, isTerminal: false },
    { departmentSlug: 'progi', code: 'IN_PROGRESS', label: 'W trakcie', color: '#f59e0b', sortOrder: 40, isTerminal: false },
    { departmentSlug: 'progi', code: 'DONE', label: 'Gotowe', color: '#10b981', sortOrder: 50, isTerminal: true },

    { departmentSlug: 'blotniki', code: 'CUTTING_IN_PROGRESS', label: 'W trakcie cięcia', color: '#ea580c', sortOrder: 10, isTerminal: false },
    { departmentSlug: 'blotniki', code: 'LASER_CUT', label: 'Wycięte laser', color: '#64748b', sortOrder: 20, isTerminal: false },
    { departmentSlug: 'blotniki', code: 'READY_KAMIONKA', label: 'Do zabrania - Kamionka', color: '#2563eb', sortOrder: 30, isTerminal: false },
    { departmentSlug: 'blotniki', code: 'READY_LASKOWA', label: 'Do zabrania - Laskowa', color: '#dc2626', sortOrder: 30, isTerminal: false },
    { departmentSlug: 'blotniki', code: 'READY_GROSZEK', label: 'Do zabrania - Groszek', color: '#0891b2', sortOrder: 30, isTerminal: false },
    { departmentSlug: 'blotniki', code: 'PRESSING_IN_PROGRESS', label: 'W trakcie tłoczenia', color: '#f59e0b', sortOrder: 50, isTerminal: false },
    { departmentSlug: 'blotniki', code: 'PRESSED', label: 'Wytłoczone', color: '#0f766e', sortOrder: 60, isTerminal: false },
    { departmentSlug: 'blotniki', code: 'WELDING_TODO', label: 'Do zgrzania', color: '#7c3aed', sortOrder: 70, isTerminal: false },
    { departmentSlug: 'blotniki', code: 'PACKED', label: 'Spakowane', color: '#10b981', sortOrder: 80, isTerminal: true },

    { departmentSlug: 'opaski', code: 'CUTTING_IN_PROGRESS', label: 'W trakcie cięcia', color: '#2563eb', sortOrder: 10, isTerminal: false },
    { departmentSlug: 'opaski', code: 'IN_PROGRESS', label: 'W trakcie produkcji', color: '#f59e0b', sortOrder: 20, isTerminal: false },
    { departmentSlug: 'opaski', code: 'DONE', label: 'Do malowania', color: '#10b981', sortOrder: 30, isTerminal: false },
    { departmentSlug: 'opaski', code: 'PAINTING_IN_PROGRESS', label: 'W trakcie malowania', color: '#7c3aed', sortOrder: 40, isTerminal: false },
    { departmentSlug: 'opaski', code: 'PACKED', label: 'Spakowane', color: '#0f766e', sortOrder: 50, isTerminal: true },

    { departmentSlug: 'ss', code: 'CUTTING_IN_PROGRESS', label: 'W trakcie cięcia', color: '#ea580c', sortOrder: 10, isTerminal: false },
    { departmentSlug: 'ss', code: 'LASER_CUT', label: 'Wycięte laser', color: '#64748b', sortOrder: 20, isTerminal: false },
    { departmentSlug: 'ss', code: 'READY_KAMIONKA', label: 'Do zabrania - Kamionka', color: '#2563eb', sortOrder: 30, isTerminal: false },
    { departmentSlug: 'ss', code: 'READY_LASKOWA', label: 'Do zabrania - Laskowa', color: '#dc2626', sortOrder: 30, isTerminal: false },
    { departmentSlug: 'ss', code: 'READY_GROSZEK', label: 'Do zabrania - Groszek', color: '#0891b2', sortOrder: 30, isTerminal: false },
    { departmentSlug: 'ss', code: 'PRESSING_IN_PROGRESS', label: 'W trakcie tłoczenia', color: '#f59e0b', sortOrder: 50, isTerminal: false },
    { departmentSlug: 'ss', code: 'PRESSED', label: 'Wytłoczone', color: '#0f766e', sortOrder: 60, isTerminal: false },
    { departmentSlug: 'ss', code: 'WELDING_TODO', label: 'Do zgrzania', color: '#7c3aed', sortOrder: 70, isTerminal: false },
    { departmentSlug: 'ss', code: 'PACKED', label: 'Spakowane', color: '#10b981', sortOrder: 80, isTerminal: true },
];

function runPrisma(...args: string[]): boolean {
    const result = spawnSync(process.execPath, [prismaCliPath, ...args], { stdio: 'inherit' });
    if (result.error) {
        throw new Error(`Nie udało się uruchomić Prisma: ${result.error.message}`);
    }
    if (result.signal) {
        throw new Error(`Prisma została przerwana sygnałem ${result.signal}.`);
    }

    return result.status === 0;
}

function runNpm(...args: string[]): void {
    const npmCliPath = process.env.npm_execpath;
    if (!npmCliPath) {
        throw new Error('Uruchom bootstrap poleceniem npm run bootstrap:fresh.');
    }

    const result = spawnSync(process.execPath, [npmCliPath, ...args], { stdio: 'inherit' });
    if (result.error) {
        throw new Error(`Nie udało się uruchomić npm: ${result.error.message}`);
    }
    if (result.signal) {
        throw new Error(`npm został przerwany sygnałem ${result.signal}.`);
    }
    if (result.status === 0) return;

    throw new Error(`Nie udało się wykonać: npm ${args.join(' ')}`);
}

async function getBootstrapState(): Promise<'empty' | 'waiting-for-configuration'> {
    const migrationTable = await prisma.$queryRaw<Array<{ exists: boolean }>>`
        SELECT EXISTS (
            SELECT 1
            FROM information_schema.tables
            WHERE table_schema = current_schema()
              AND table_name = '_prisma_migrations'
        ) AS "exists"
    `;
    if (!migrationTable[0]?.exists) return 'empty';

    const migrations = await prisma.$queryRaw<Array<{
        migrationName: string;
        finishedAt: Date | null;
        rolledBackAt: Date | null;
    }>>`
        SELECT
            "migration_name" AS "migrationName",
            "finished_at" AS "finishedAt",
            "rolled_back_at" AS "rolledBackAt"
        FROM "_prisma_migrations"
    `;
    if (migrations.length === 0) return 'empty';

    const pendingMigration = migrations.find((migration) => (
        migration.migrationName === blockingMigration
        && migration.finishedAt === null
        && migration.rolledBackAt === null
    ));
    const hasUnexpectedState = migrations.some((migration) => (
        migration.finishedAt === null
        && migration.rolledBackAt === null
        && migration.migrationName !== blockingMigration
    ));
    if (pendingMigration && !hasUnexpectedState) return 'waiting-for-configuration';

    throw new Error('bootstrap:fresh działa wyłącznie na pustej bazie danych.');
}

async function ensureExpectedFailedMigration(): Promise<void> {
    const failedMigrations = await prisma.$queryRaw<Array<{ migrationName: string }>>`
        SELECT "migration_name" AS "migrationName"
        FROM "_prisma_migrations"
        WHERE "finished_at" IS NULL
          AND "rolled_back_at" IS NULL
    `;

    if (failedMigrations.length === 1 && failedMigrations[0]?.migrationName === blockingMigration) return;

    throw new Error(
        `Migracje nie zatrzymały się na oczekiwanej migracji ${blockingMigration}. Bootstrap przerwany bez maskowania błędu.`,
    );
}

async function createBootstrapConfiguration(): Promise<void> {
    for (const department of departments) {
        await prisma.$executeRaw(Prisma.sql`
            INSERT INTO "departments" ("slug", "name", "shortcut", "color", "active", "created_at", "updated_at")
            VALUES (${department.slug}, ${department.name}, ${department.shortcut}, ${department.color}, 1, NOW(), NOW())
            ON CONFLICT ("slug") DO NOTHING
        `);
    }

    for (const status of departmentStatuses) {
        await prisma.$executeRaw(Prisma.sql`
            INSERT INTO "workflow_statuses" (
                "scope", "department_id", "code", "label", "color", "icon", "sort_order",
                "is_default", "is_terminal", "active", "created_at", "updated_at"
            )
            SELECT 'department_item', department."id", ${status.code}, ${status.label}, ${status.color}, NULL,
                ${status.sortOrder}, false, ${status.isTerminal}, true, NOW(), NOW()
            FROM "departments" AS department
            WHERE department."slug" = ${status.departmentSlug}
            ON CONFLICT ("scope", "department_id", "code") WHERE "department_id" IS NOT NULL
            DO NOTHING
        `);
    }
}

async function main(): Promise<void> {
    const bootstrapState = await getBootstrapState();

    if (bootstrapState === 'empty' && runPrisma('migrate', 'deploy')) {
        throw new Error('Migracje nie zatrzymały się na konfiguracji działów. Bootstrap nie jest potrzebny dla tej bazy.');
    }

    await ensureExpectedFailedMigration();
    await createBootstrapConfiguration();
    await prisma.$disconnect();

    if (!runPrisma('migrate', 'resolve', '--rolled-back', blockingMigration)) {
        throw new Error(`Nie udało się wycofać nieudanej migracji ${blockingMigration}.`);
    }

    if (!runPrisma('migrate', 'deploy')) {
        throw new Error('Nie udało się dokończyć migracji po utworzeniu konfiguracji startowej.');
    }

    if (!runPrisma('generate')) {
        throw new Error('Nie udało się wygenerować klienta Prisma.');
    }

    runNpm('exec', '--', 'tsx', 'scripts/seeders/seed-workflow-statuses.ts');
    runNpm('exec', '--', 'tsx', 'scripts/seeders/seed-roles-privileges.ts');
    runNpm('run', 'seed:user');
}

main()
    .catch((error: unknown) => {
        console.error(`\nBłąd bootstrapu: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
