import { AppError, ErrorNames } from '../../errors/errors.js';
import { toPermissionModuleResponse } from './mappers/permissionModule.mapper.js';
import { PermissionsRepository } from './repository/permissions.repository.js';
import type {
    AddPermissionModuleRequest,
    GetPermissionModulesQuery,
    PatchPermissionModuleRequest,
} from './types/permissions.request.types.js';
import type { PermissionModuleResponse } from './types/permissions.response.types.js';

const permissionsRepository = new PermissionsRepository();

export class PermissionsService {
    async getModules(query: GetPermissionModulesQuery): Promise<PermissionModuleResponse[]> {
        const modules = await permissionsRepository.findModules(query);

        return modules.map(toPermissionModuleResponse);
    }

    async getModule(id: number): Promise<PermissionModuleResponse> {
        const module = await this.ensureModuleExists(id);

        return toPermissionModuleResponse(module);
    }

    async addModule(input: AddPermissionModuleRequest): Promise<PermissionModuleResponse> {
        await this.ensureModuleSlugIsAvailable(input.slug);

        const module = await permissionsRepository.createModule(input);

        return toPermissionModuleResponse(module);
    }

    async patchModule(id: number, input: PatchPermissionModuleRequest): Promise<PermissionModuleResponse> {
        const currentModule = await this.ensureModuleExists(id);

        if (Object.keys(input).length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie podano danych do aktualizacji modułu.',
            );
        }

        if (input.slug && input.slug !== currentModule.slug) {
            await this.ensureModuleSlugIsAvailable(input.slug);
        }

        const module = await permissionsRepository.updateModule(id, input);

        return toPermissionModuleResponse(module);
    }

    async deleteModule(id: number): Promise<void> {
        await this.ensureModuleExists(id);
        await permissionsRepository.deactivateModule(id);
    }

    private async ensureModuleExists(id: number) {
        const module = await permissionsRepository.findModuleById(id);
        if (module) return module;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Moduł nie istnieje.',
        );
    }

    private async ensureModuleSlugIsAvailable(slug: string): Promise<void> {
        const module = await permissionsRepository.findModuleBySlug(slug);
        if (!module) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Moduł o takim slugu już istnieje.',
        );
    }
}
