import { AppError, ErrorNames } from '../../errors/errors.js';
import { toDepartmentResponse, toDepartmentSettingsResponse } from './mappers/department.mapper.js';
import { DepartmentsRepository } from './repository/departments.repository.js';
import type {
    AddDepartmentRequest,
    GetDepartmentsQuery,
    PatchDepartmentRequest,
} from './types/requests/departments.request.types.js';
import type {
    DepartmentResponse,
    DepartmentSettingsOptionsResponse,
    DepartmentSettingsResponse,
} from './types/responses/departments.response.types.js';

const departmentsRepository = new DepartmentsRepository();

export class DepartmentsService {
    async getDepartments(query: GetDepartmentsQuery): Promise<DepartmentResponse[]> {
        const departments = await departmentsRepository.findDepartments(query);

        return departments.map(toDepartmentResponse);
    }

    async getDepartment(id: number): Promise<DepartmentResponse> {
        const department = await this.ensureDepartmentExists(id);

        return toDepartmentResponse(department);
    }

    async addDepartment(input: AddDepartmentRequest): Promise<DepartmentResponse> {
        await this.ensureDepartmentSlugIsAvailable(input.slug);

        const department = await departmentsRepository.createDepartment(input);

        return toDepartmentResponse(department);
    }

    async patchDepartment(id: number, input: PatchDepartmentRequest): Promise<DepartmentResponse> {
        const currentDepartment = await this.ensureDepartmentExists(id);

        if (Object.keys(input).length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie podano danych do aktualizacji działu.',
            );
        }

        if (input.slug && input.slug !== currentDepartment.slug) {
            await this.ensureDepartmentSlugIsAvailable(input.slug);
        }

        const department = await departmentsRepository.updateDepartment(id, input);

        return toDepartmentResponse(department);
    }

    async deleteDepartment(id: number): Promise<void> {
        await this.ensureDepartmentExists(id);
        await departmentsRepository.deactivateDepartment(id);
    }

    async getDepartmentSettings(): Promise<DepartmentSettingsOptionsResponse> {
        const [departments, options] = await Promise.all([
            departmentsRepository.findDepartmentSettings(),
            departmentsRepository.findDepartmentSettingsOptions(),
        ]);

        return {
            departments: departments.map(toDepartmentSettingsResponse),
            supervisors: options.supervisors,
            printClients: options.printClients,
        };
    }

    async patchDepartmentSettings(
        id: number,
        input: {
            supervisorUserId?: number | null;
            defaultPrintClientId?: number | null;
            overrideShortageQuantityWithMoq?: boolean;
            autoCreatePrintJobForShortage?: boolean;
        },
    ): Promise<DepartmentSettingsResponse> {
        const currentDepartment = await this.ensureDepartmentSettingsExists(id);
        const defaultPrintClientId =
            input.defaultPrintClientId === undefined
                ? currentDepartment.defaultPrintClientId
                : input.defaultPrintClientId;
        const autoCreatePrintJobForShortage =
            input.autoCreatePrintJobForShortage ?? currentDepartment.autoCreatePrintJobForShortage;

        if (input.supervisorUserId) {
            await this.ensureSupervisorExists(input.supervisorUserId);
        }

        if (input.defaultPrintClientId) {
            await this.ensureActivePrintClientExists(input.defaultPrintClientId);
        }

        if (autoCreatePrintJobForShortage && !defaultPrintClientId) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Aby automatycznie tworzyć zadania druku, ustaw domyślną drukarkę działu.',
            );
        }

        const department = await departmentsRepository.updateDepartmentSettings(id, {
            ...input,
        });

        return toDepartmentSettingsResponse(department);
    }

    private async ensureDepartmentExists(id: number) {
        const department = await departmentsRepository.findDepartmentById(id);
        if (department) return department;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Dział nie istnieje.',
        );
    }

    private async ensureDepartmentSlugIsAvailable(slug: string): Promise<void> {
        const department = await departmentsRepository.findDepartmentBySlug(slug);
        if (!department) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Dział o takim slugu już istnieje.',
        );
    }

    private async ensureDepartmentSettingsExists(id: number) {
        const department = await departmentsRepository.findDepartmentSettingsById(id);
        if (department) return department;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Dział nie istnieje.');
    }

    private async ensureSupervisorExists(id: number): Promise<void> {
        if (await departmentsRepository.findSupervisorById(id)) return;

        throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybrany opiekun nie istnieje.');
    }

    private async ensureActivePrintClientExists(id: number): Promise<void> {
        if (await departmentsRepository.findActivePrintClientById(id)) return;

        throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybrana drukarka nie istnieje lub jest nieaktywna.');
    }
}
