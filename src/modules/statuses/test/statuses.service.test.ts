import type { WorkflowStatus } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError, ErrorNames } from '../../../errors/errors.js';
import { statusScopes } from '../constants/statuses.const.js';
import type { StatusesRepository } from '../repository/statuses.repository.js';
import { StatusesService } from '../statuses.service.js';
import type { CreateEditableStatusRequest } from '../types/requests/statuses.request.types.js';

// Serwis tworzy repozytorium przy imporcie, dlatego podmieniamy cały moduł przed jego załadowaniem.
const repository = vi.hoisted(() => ({
    findStatuses: vi.fn<StatusesRepository['findStatuses']>(),
    findStatusById: vi.fn<StatusesRepository['findStatusById']>(),
    createStatus: vi.fn<StatusesRepository['createStatus']>(),
    updateStatus: vi.fn<StatusesRepository['updateStatus']>(),
    deleteStatus: vi.fn<StatusesRepository['deleteStatus']>(),
    departmentExists: vi.fn<StatusesRepository['departmentExists']>(),
    countStatusUsage: vi.fn<StatusesRepository['countStatusUsage']>(),
    findActiveRoleConflict: vi.fn<StatusesRepository['findActiveRoleConflict']>(),
}));

vi.mock('../repository/statuses.repository.js', () => ({
    StatusesRepository: class {
        findStatuses = repository.findStatuses;
        findStatusById = repository.findStatusById;
        createStatus = repository.createStatus;
        updateStatus = repository.updateStatus;
        deleteStatus = repository.deleteStatus;
        departmentExists = repository.departmentExists;
        countStatusUsage = repository.countStatusUsage;
        findActiveRoleConflict = repository.findActiveRoleConflict;
    },
}));

// AppError pozostaje prawdziwy, ale jego moduł nie odczytuje .env ani nie otwiera plików logów.
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({
    errorLogger: { error: vi.fn() },
}));

function makeStatus(overrides: Partial<WorkflowStatus> = {}): WorkflowStatus {
    return {
        id: 1,
        scope: statusScopes.shortage,
        code: 'CUSTOM_TEST',
        label: 'Do realizacji',
        color: '#64748b',
        icon: null,
        sortOrder: 0,
        isDefault: false,
        isCutStatus: false,
        isTerminal: false,
        isArchiveStatus: false,
        active: true,
        departmentId: null,
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
        updatedAt: new Date('2026-01-02T10:00:00.000Z'),
        ...overrides,
    };
}

function makeCreateInput(overrides: Partial<CreateEditableStatusRequest> = {}): CreateEditableStatusRequest {
    return {
        scope: statusScopes.shortage,
        label: 'Nowy status',
        color: '#64748b',
        sortOrder: 0,
        active: true,
        ...overrides,
    };
}

const service = new StatusesService();

beforeEach(() => {
    vi.resetAllMocks();
    repository.findStatusById.mockResolvedValue(makeStatus());
    repository.departmentExists.mockResolvedValue(true);
    repository.countStatusUsage.mockResolvedValue(0);
    repository.findActiveRoleConflict.mockResolvedValue(null);
    repository.createStatus.mockImplementation(async (data) => makeStatus(data));
    repository.updateStatus.mockImplementation(async (id, data) => makeStatus({ id, ...data }));
});

describe('StatusesService', () => {
    describe('getStatuses', () => {
        it('przekazuje filtry i zwraca statusy z datami w formacie odpowiedzi API', async () => {
            const query = { scope: statusScopes.department_item, departmentId: 2, active: false };
            const status = makeStatus({ ...query, color: null, icon: 'check' });
            repository.findStatuses.mockResolvedValue([status]);

            const result = await service.getStatuses(query);

            expect(repository.findStatuses).toHaveBeenCalledWith(query);
            expect(result).toEqual([{
                ...status,
                createdAt: '2026-01-01T10:00:00.000Z',
                updatedAt: '2026-01-02T10:00:00.000Z',
            }]);
        });

        it('zwraca pustą listę, jeśli żaden status nie pasuje do filtrów', async () => {
            repository.findStatuses.mockResolvedValue([]);

            await expect(service.getStatuses({})).resolves.toEqual([]);
        });
    });

    describe('getStatus', () => {
        it('zwraca również nieaktywny status', async () => {
            const status = makeStatus({ active: false });
            repository.findStatusById.mockResolvedValue(status);

            await expect(service.getStatus(status.id)).resolves.toEqual({
                ...status,
                createdAt: '2026-01-01T10:00:00.000Z',
                updatedAt: '2026-01-02T10:00:00.000Z',
            });
            expect(repository.findStatusById).toHaveBeenCalledWith(status.id);
        });

        it('zgłasza 404, jeśli status nie istnieje', async () => {
            repository.findStatusById.mockResolvedValue(null);
            const operation = service.getStatus(123);

            await expect(operation).rejects.toBeInstanceOf(AppError);
            await expect(operation).rejects.toMatchObject({
                name: ErrorNames.RESOURCE_NOT_FOUND,
                statusCode: 404,
            });
        });
    });

    describe('createStatus', () => {
        it('tworzy globalny status z domyślnymi rolami i wygenerowanym kodem', async () => {
            const input = makeCreateInput();

            const result = await service.createStatus(input);

            expect(repository.createStatus).toHaveBeenCalledExactlyOnceWith({
                ...input,
                departmentId: null,
                isCutStatus: false,
                isTerminal: false,
                isArchiveStatus: false,
                code: expect.stringMatching(/^CUSTOM_[0-9A-F]{32}$/),
            });
            expect(result).toMatchObject({
                label: input.label,
                code: expect.stringMatching(/^CUSTOM_[0-9A-F]{32}$/),
                departmentId: null,
                createdAt: '2026-01-01T10:00:00.000Z',
            });
            expect(repository.departmentExists).not.toHaveBeenCalled();
        });

        it('tworzy status pozycji działowej po sprawdzeniu istnienia działu', async () => {
            const input = makeCreateInput({ scope: statusScopes.department_item, departmentId: 2 });

            await expect(service.createStatus(input)).resolves.toMatchObject({ departmentId: 2 });
            expect(repository.departmentExists).toHaveBeenCalledWith(2);
            expect(repository.createStatus).toHaveBeenCalledWith(expect.objectContaining(input));
        });

        it('ustawia rolę końcową dla statusu archiwalnego i sprawdza tylko rolę archiwalną', async () => {
            const input = makeCreateInput({ isArchiveStatus: true, isTerminal: false });

            await expect(service.createStatus(input)).resolves.toMatchObject({
                isArchiveStatus: true,
                isTerminal: true,
            });
            expect(repository.createStatus).toHaveBeenCalledWith(expect.objectContaining({ isTerminal: true }));
            expect(repository.findActiveRoleConflict).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ scope: statusScopes.shortage, departmentId: null }),
                'isArchiveStatus',
            );
        });

        it.each(['isCutStatus', 'isTerminal', 'isArchiveStatus'] as const)(
            'odrzuca zajętą rolę %s bez zapisu statusu',
            async (role) => {
                repository.findActiveRoleConflict.mockResolvedValue(makeStatus({ label: 'Zajęta rola' }));

                await expect(service.createStatus(makeCreateInput({ [role]: true }))).rejects.toMatchObject({
                    name: ErrorNames.CONFLICT,
                    statusCode: 409,
                });
                expect(repository.findActiveRoleConflict).toHaveBeenCalledWith(
                    expect.objectContaining({ scope: statusScopes.shortage, departmentId: null }), role,
                );
                expect(repository.createStatus).not.toHaveBeenCalled();
            },
        );

        it('pozwala zapisać nieaktywny status z rolą bez sprawdzania jej zajęcia', async () => {
            await service.createStatus(makeCreateInput({ active: false, isTerminal: true }));

            expect(repository.findActiveRoleConflict).not.toHaveBeenCalled();
            expect(repository.createStatus).toHaveBeenCalledOnce();
        });

        it.each([null, undefined])('odrzuca status pozycji działowej bez działu (%s)', async (departmentId) => {
            const input = makeCreateInput({ scope: statusScopes.department_item, departmentId });

            await expect(service.createStatus(input)).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.createStatus).not.toHaveBeenCalled();
        });

        it('odrzuca nieistniejący dział', async () => {
            repository.departmentExists.mockResolvedValue(false);

            await expect(service.createStatus(makeCreateInput({
                scope: statusScopes.department_item, departmentId: 2,
            }))).rejects.toMatchObject({ statusCode: 404 });
            expect(repository.createStatus).not.toHaveBeenCalled();
        });

        it('odrzuca przypisanie statusu braku do działu', async () => {
            await expect(service.createStatus(makeCreateInput({ departmentId: 2 })))
                .rejects.toMatchObject({ statusCode: 422 });
            expect(repository.createStatus).not.toHaveBeenCalled();
        });

        it('odrzuca połączenie roli cięcia z rolą końcową', async () => {
            await expect(service.createStatus(makeCreateInput({ isCutStatus: true, isTerminal: true })))
                .rejects.toMatchObject({ statusCode: 422 });
            expect(repository.createStatus).not.toHaveBeenCalled();
        });

        it.each([undefined, false])(
            'odrzuca połączenie cięcia z archiwizacją przy isTerminal = %s',
            async (isTerminal) => {
                await expect(service.createStatus(makeCreateInput({
                    isCutStatus: true, isArchiveStatus: true, isTerminal,
                }))).rejects.toMatchObject({ name: ErrorNames.VALIDATION_ERROR, statusCode: 422 });
                expect(repository.findActiveRoleConflict).not.toHaveBeenCalled();
                expect(repository.createStatus).not.toHaveBeenCalled();
            },
        );

        it('odrzuca rolę archiwalną dla statusu pozycji działowej', async () => {
            await expect(service.createStatus(makeCreateInput({
                scope: statusScopes.department_item, departmentId: 2, isArchiveStatus: true,
            }))).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.createStatus).not.toHaveBeenCalled();
        });
    });

    describe('patchStatus', () => {
        it('zmienia etykietę używanego statusu bez zmiany jego ról', async () => {
            const current = makeStatus({ isTerminal: true });
            repository.findStatusById.mockResolvedValue(current);
            repository.countStatusUsage.mockResolvedValue(5);
            repository.updateStatus.mockResolvedValue({ ...current, label: 'Zakończony' });

            await expect(service.patchStatus(current.id, { label: 'Zakończony' }))
                .resolves.toMatchObject({ label: 'Zakończony', isTerminal: true });
            expect(repository.updateStatus).toHaveBeenCalledExactlyOnceWith(current.id, { label: 'Zakończony' });
            expect(repository.countStatusUsage).not.toHaveBeenCalled();
            expect(repository.findActiveRoleConflict).not.toHaveBeenCalled();
        });

        it.each(['isCutStatus', 'isTerminal', 'isArchiveStatus'] as const)(
            'blokuje nadanie roli %s statusowi użytemu w historii',
            async (role) => {
                const current = makeStatus();
                repository.countStatusUsage.mockResolvedValue(1);

                await expect(service.patchStatus(current.id, { [role]: true }))
                    .rejects.toMatchObject({ statusCode: 409 });
                expect(repository.countStatusUsage).toHaveBeenCalledWith(current, false);
                expect(repository.updateStatus).not.toHaveBeenCalled();
            },
        );

        it.each(['isCutStatus', 'isTerminal', 'isArchiveStatus'] as const)(
            'blokuje odebranie roli %s statusowi użytemu w historii',
            async (role) => {
                repository.findStatusById.mockResolvedValue(makeStatus({ [role]: true }));
                repository.countStatusUsage.mockResolvedValue(1);

                await expect(service.patchStatus(1, { [role]: false }))
                    .rejects.toMatchObject({ statusCode: 409 });
                expect(repository.updateStatus).not.toHaveBeenCalled();
            },
        );

        it('pozwala nadać wolną rolę nieużywanemu statusowi', async () => {
            const current = makeStatus();

            await service.patchStatus(current.id, { isCutStatus: true });

            expect(repository.countStatusUsage).toHaveBeenCalledWith(current, false);
            expect(repository.findActiveRoleConflict).toHaveBeenCalledWith(current, 'isCutStatus');
            expect(repository.updateStatus).toHaveBeenCalledWith(current.id, { isCutStatus: true });
        });

        it('wymusza rolę końcową przy nadaniu roli archiwalnej', async () => {
            await expect(service.patchStatus(1, { isArchiveStatus: true, isTerminal: false }))
                .resolves.toMatchObject({ isArchiveStatus: true, isTerminal: true });
            expect(repository.updateStatus).toHaveBeenCalledWith(1, { isArchiveStatus: true, isTerminal: true });
            expect(repository.findActiveRoleConflict).toHaveBeenCalledExactlyOnceWith(makeStatus(), 'isArchiveStatus');
        });

        it('blokuje dezaktywację statusu używanego przez aktywne rekordy', async () => {
            const current = makeStatus();
            repository.countStatusUsage.mockResolvedValue(1);

            await expect(service.patchStatus(current.id, { active: false }))
                .rejects.toMatchObject({ statusCode: 409 });
            expect(repository.countStatusUsage).toHaveBeenCalledWith(current, true);
            expect(repository.updateStatus).not.toHaveBeenCalled();
        });

        it('pozwala dezaktywować status używany wyłącznie w historii', async () => {
            repository.countStatusUsage.mockImplementation(async (_status, activeOnly) => activeOnly ? 0 : 5);

            await expect(service.patchStatus(1, { active: false })).resolves.toMatchObject({ active: false });
            expect(repository.countStatusUsage).toHaveBeenCalledExactlyOnceWith(makeStatus(), true);
            expect(repository.updateStatus).toHaveBeenCalledWith(1, { active: false });
        });

        it('nie sprawdza ponownie użycia przy pozostawieniu statusu nieaktywnym', async () => {
            repository.findStatusById.mockResolvedValue(makeStatus({ active: false }));

            await service.patchStatus(1, { active: false });

            expect(repository.countStatusUsage).not.toHaveBeenCalled();
            expect(repository.updateStatus).toHaveBeenCalledOnce();
        });

        it('blokuje aktywację statusu, gdy jego rola jest zajęta', async () => {
            const current = makeStatus({ active: false, isTerminal: true });
            repository.findStatusById.mockResolvedValue(current);
            repository.findActiveRoleConflict.mockResolvedValue(makeStatus({ id: 2, isTerminal: true }));

            await expect(service.patchStatus(current.id, { active: true }))
                .rejects.toMatchObject({ statusCode: 409 });
            expect(repository.findActiveRoleConflict).toHaveBeenCalledWith(current, 'isTerminal');
            expect(repository.updateStatus).not.toHaveBeenCalled();
        });

        it('pozwala aktywować status z wolną rolą', async () => {
            const current = makeStatus({ active: false, isTerminal: true });
            repository.findStatusById.mockResolvedValue(current);

            await service.patchStatus(current.id, { active: true });

            expect(repository.findActiveRoleConflict).toHaveBeenCalledWith(current, 'isTerminal');
            expect(repository.updateStatus).toHaveBeenCalledWith(current.id, { active: true });
        });

        it('odrzuca połączenie istniejącej roli cięcia z nową rolą końcową', async () => {
            repository.findStatusById.mockResolvedValue(makeStatus({ isCutStatus: true }));

            await expect(service.patchStatus(1, { isTerminal: true })).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.updateStatus).not.toHaveBeenCalled();
        });

        it.each([undefined, false])(
            'odrzuca archiwizację statusu cięcia przy isTerminal = %s',
            async (isTerminal) => {
                repository.findStatusById.mockResolvedValue(makeStatus({ isCutStatus: true }));

                await expect(service.patchStatus(1, { isArchiveStatus: true, isTerminal }))
                    .rejects.toMatchObject({ name: ErrorNames.VALIDATION_ERROR, statusCode: 422 });
                expect(repository.updateStatus).not.toHaveBeenCalled();
            },
        );

        it('odrzuca nadanie roli archiwalnej statusowi pozycji działowej', async () => {
            repository.findStatusById.mockResolvedValue(makeStatus({ scope: statusScopes.department_item, departmentId: 2 }));

            await expect(service.patchStatus(1, { isArchiveStatus: true })).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.updateStatus).not.toHaveBeenCalled();
        });
    });

    describe('deleteStatus', () => {
        it.each([
            { scope: statusScopes.shortage, departmentId: null },
            { scope: statusScopes.department_item, departmentId: 2 },
        ])('usuwa nieużywany status $scope', async (configuration) => {
            const current = makeStatus(configuration);
            repository.findStatusById.mockResolvedValue(current);

            await expect(service.deleteStatus(current.id)).resolves.toBeUndefined();
            expect(repository.countStatusUsage).toHaveBeenCalledWith(current, false);
            expect(repository.deleteStatus).toHaveBeenCalledExactlyOnceWith(current.id);
        });

        it('blokuje usunięcie statusu używanego również w historii', async () => {
            repository.countStatusUsage.mockResolvedValue(1);

            await expect(service.deleteStatus(1)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.countStatusUsage).toHaveBeenCalledWith(makeStatus(), false);
            expect(repository.deleteStatus).not.toHaveBeenCalled();
        });
    });

    // Te same zabezpieczenia obowiązują przy edycji i usuwaniu statusów.
    describe.each(['patchStatus', 'deleteStatus'] as const)('%s — dostępność statusu', (method) => {
        function execute() {
            return method === 'patchStatus'
                ? service.patchStatus(1, { label: 'Nowa nazwa' })
                : service.deleteStatus(1);
        }

        it('zgłasza 404 dla nieistniejącego statusu bez zapisu', async () => {
            repository.findStatusById.mockResolvedValue(null);

            await expect(execute()).rejects.toMatchObject({ statusCode: 404 });
            expect(repository.updateStatus).not.toHaveBeenCalled();
            expect(repository.deleteStatus).not.toHaveBeenCalled();
        });

        it.each([
            { scope: statusScopes.warehouse_item, departmentId: null },
            { scope: statusScopes.shortage, departmentId: 2 },
            { scope: statusScopes.department_item, departmentId: null },
        ])('odrzuca niedozwoloną konfigurację $scope / $departmentId', async (configuration) => {
            repository.findStatusById.mockResolvedValue(makeStatus(configuration));

            await expect(execute()).rejects.toMatchObject({ name: ErrorNames.FORBIDDEN, statusCode: 403 });
            expect(repository.updateStatus).not.toHaveBeenCalled();
            expect(repository.deleteStatus).not.toHaveBeenCalled();
        });
    });

    it('przekazuje błąd repozytorium i nie wykonuje zapisu po nieudanym odczycie', async () => {
        const error = new Error('Błąd odczytu statusu');
        repository.findStatusById.mockRejectedValue(error);

        await expect(service.patchStatus(1, { label: 'Nowa nazwa' })).rejects.toBe(error);
        expect(repository.updateStatus).not.toHaveBeenCalled();
    });

});
