import { AppError, ErrorNames } from '../../errors/errors.js';
import { toDepartmentResponse } from './mappers/department.mapper.js';
import { DepartmentsRepository } from './repository/departments.repository.js';
import type {
    AddDepartmentRequest,
    GetDepartmentsQuery,
    PatchDepartmentRequest,
} from './types/requests/departments.request.types.js';
import type { DepartmentResponse } from './types/responses/departments.response.types.js';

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
}
