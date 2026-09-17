import { AppError, ErrorNames } from '../../errors/errors.js';
import bcrypt from 'bcrypt';
import { toPermissionModuleResponse } from './mappers/permissionModule.mapper.js';
import { PermissionsRepository } from './repository/permissions.repository.js';
import type {
    AddPermissionModuleRequest,
    GetPermissionModulesQuery,
    PatchPermissionModuleRequest,
    AddPermissionUserRequest,
    PatchPermissionUserRequest,
    PatchPermissionUserPasswordRequest,
} from './types/requests/permissions.request.types.js';
import type { PermissionModuleResponse } from './types/responses/permissions.response.types.js';
import type { PermissionAccessOptionsResponse, PermissionUserResponse } from './types/responses/permissions.response.types.js';
import type { PermissionUserWithAccess } from './repository/permissions.repository.js';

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

        if (input.active === false) {
            await permissionsRepository.deactivateModule(id, input);
            return toPermissionModuleResponse(await this.ensureModuleExists(id));
        }

        const module = await permissionsRepository.updateModule(id, input);

        return toPermissionModuleResponse(module);
    }

    async deleteModule(id: number): Promise<void> {
        await this.ensureModuleExists(id);
        await permissionsRepository.deactivateModule(id);
    }

    async getAccessOptions(): Promise<PermissionAccessOptionsResponse> {
        const options = await permissionsRepository.findAccessOptions();
        return { departments: options.departments, modules: options.modules.map(toPermissionModuleResponse) };
    }

    async getUsers(): Promise<PermissionUserResponse[]> {
        const users = await permissionsRepository.findUsers();
        return users.map(toPermissionUserResponse);
    }

    async addUser(input: AddPermissionUserRequest): Promise<PermissionUserResponse> {
        await this.ensureUsernameIsAvailable(input.username);
        await this.ensureAccessOptionsExist(input);
        const passwordHash = await bcrypt.hash(input.password, 10);
        const user = await permissionsRepository.createUser({ ...input, passwordHash });
        return toPermissionUserResponse(user);
    }

    async patchUser(id: number, input: PatchPermissionUserRequest): Promise<PermissionUserResponse> {
        const currentUser = await this.ensureUserExists(id);
        if (input.username && input.username !== currentUser.username) {
            await this.ensureUsernameIsAvailable(input.username);
        }
        await this.ensureAccessOptionsExist(input);
        const user = await permissionsRepository.updateUser(id, input);
        return toPermissionUserResponse(user);
    }

    async patchUserPassword(id: number, input: PatchPermissionUserPasswordRequest): Promise<void> {
        await this.ensureUserExists(id);
        await permissionsRepository.updateUserPassword(id, await bcrypt.hash(input.password, 10));
    }

    async deleteUser(id: number, currentUserId: number): Promise<void> {
        if (id === currentUserId) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Nie możesz usunąć własnego konta.');
        }
        await this.ensureUserExists(id);
        await permissionsRepository.deleteUser(id);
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

    private async ensureUserExists(id: number): Promise<PermissionUserWithAccess> {
        const user = await permissionsRepository.findUserById(id);
        if (user) return user;
        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Użytkownik nie istnieje.');
    }

    private async ensureUsernameIsAvailable(username: string): Promise<void> {
        const user = await permissionsRepository.findUserByUsername(username);
        if (!user) return;
        throw new AppError(ErrorNames.CONFLICT, 409, 'Użytkownik o takiej nazwie już istnieje.');
    }

    private async ensureAccessOptionsExist(input: Pick<AddPermissionUserRequest, 'departmentAccesses' | 'moduleAccesses'>): Promise<void> {
        if (new Set(input.departmentAccesses.map((access) => access.departmentId)).size !== input.departmentAccesses.length ||
            new Set(input.moduleAccesses.map((access) => access.moduleId)).size !== input.moduleAccesses.length) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Każdy dział i moduł może wystąpić tylko raz.');
        }
        const options = await permissionsRepository.findAccessOptions();
        const departmentIds = new Set(options.departments.map((department) => department.id));
        const moduleIds = new Set(options.modules.map((module) => module.id));
        if (input.departmentAccesses.some((access) => !departmentIds.has(access.departmentId)) ||
            input.moduleAccesses.some((access) => !moduleIds.has(access.moduleId))) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybrano nieistniejący lub nieaktywny dział albo moduł.');
        }
    }
}

function toPermissionUserResponse(user: PermissionUserWithAccess): PermissionUserResponse {
    return {
        id: user.id,
        username: user.username,
        avatar: user.avatar,
        createdAt: user.createdAt.toISOString(),
        departmentAccesses: user.departmentAccesses.map((access) => ({ id: access.departmentId, name: access.department.name, accessLevel: access.accessLevel })),
        moduleAccesses: user.moduleAccesses.map((access) => ({ id: access.moduleId, name: access.module.name, accessLevel: access.accessLevel })),
    };
}
