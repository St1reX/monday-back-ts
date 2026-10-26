import bcrypt from 'bcrypt';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { toPermissionModuleResponse } from './mappers/permissionModule.mapper.js';
import {
    toPermissionRoleResponse,
    toPermissionUserResponse,
} from './mappers/permission.mapper.js';
import {
    PermissionsRepository,
    type PermissionRoleWithAccess,
    type PermissionUserWithAccess,
} from './repository/permissions.repository.js';
import type {
    AddPermissionModuleRequest,
    AddPermissionRoleRequest,
    AddPermissionUserRequest,
    GetPermissionModulesQuery,
    PatchPermissionModuleRequest,
    PatchPermissionRoleRequest,
    PatchPermissionUserPasswordRequest,
    PatchPermissionUserRequest,
} from './types/requests/permissions.request.types.js';
import type {
    PermissionAccessOptionsResponse,
    PermissionModuleResponse,
    PermissionRoleResponse,
    PermissionUserResponse,
} from './types/responses/permissions.response.types.js';

const permissionsRepository = new PermissionsRepository();
const administratorRoleSlug = 'administrator';

export class PermissionsService {
    async getModules(query: GetPermissionModulesQuery): Promise<PermissionModuleResponse[]> {
        return (await permissionsRepository.findModules(query)).map(toPermissionModuleResponse);
    }

    async getModule(id: number): Promise<PermissionModuleResponse> {
        return toPermissionModuleResponse(await this.ensureModuleExists(id));
    }

    async addModule(input: AddPermissionModuleRequest): Promise<PermissionModuleResponse> {
        await this.ensureModuleSlugIsAvailable(input.slug);
        return toPermissionModuleResponse(await permissionsRepository.createModule(input));
    }

    async patchModule(id: number, input: PatchPermissionModuleRequest): Promise<PermissionModuleResponse> {
        const currentModule = await this.ensureModuleExists(id);
        if (input.slug && input.slug !== currentModule.slug) await this.ensureModuleSlugIsAvailable(input.slug);
        if (input.active === false) {
            await permissionsRepository.deactivateModule(id, input);
            return toPermissionModuleResponse(await this.ensureModuleExists(id));
        }
        return toPermissionModuleResponse(await permissionsRepository.updateModule(id, input));
    }

    async deleteModule(id: number): Promise<void> {
        await this.ensureModuleExists(id);
        await permissionsRepository.deactivateModule(id);
    }

    async getRoles(): Promise<PermissionRoleResponse[]> {
        return (await permissionsRepository.findRoles()).map(toPermissionRoleResponse);
    }

    async getRole(id: number): Promise<PermissionRoleResponse> {
        return toPermissionRoleResponse(await this.ensureRoleExists(id));
    }

    async addRole(input: AddPermissionRoleRequest): Promise<PermissionRoleResponse> {
        await this.ensureRoleSlugIsAvailable(input.slug);
        await this.ensureModuleAccessesExist(input.moduleAccesses);
        return toPermissionRoleResponse(await permissionsRepository.createRole(input));
    }

    async patchRole(id: number, input: PatchPermissionRoleRequest): Promise<PermissionRoleResponse> {
        const currentRole = await this.ensureRoleExists(id);
        this.ensureRoleIsEditable(currentRole);
        if (input.slug && input.slug !== currentRole.slug) await this.ensureRoleSlugIsAvailable(input.slug);
        if (input.moduleAccesses) await this.ensureModuleAccessesExist(input.moduleAccesses);
        return toPermissionRoleResponse(await permissionsRepository.updateRole(id, input));
    }

    async deleteRole(id: number): Promise<void> {
        const currentRole = await this.ensureRoleExists(id);
        this.ensureRoleIsEditable(currentRole);
        if (await permissionsRepository.countUsersWithRole(id)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można usunąć roli przypisanej do użytkowników.');
        }
        await permissionsRepository.deleteRole(id);
    }

    async getAccessOptions(): Promise<PermissionAccessOptionsResponse> {
        const options = await permissionsRepository.findAccessOptions();
        return {
            departments: options.departments,
            modules: options.modules.map(toPermissionModuleResponse),
            roles: options.roles.map((role) => ({ id: role.id, slug: role.slug, name: role.name })),
        };
    }

    async getUsers(): Promise<PermissionUserResponse[]> {
        return (await permissionsRepository.findUsers()).map(toPermissionUserResponse);
    }

    async addUser(input: AddPermissionUserRequest): Promise<PermissionUserResponse> {
        await this.ensureUsernameIsAvailable(input.username);
        await this.ensureUserAccessesExist(input);
        const passwordHash = await bcrypt.hash(input.password, 10);
        return toPermissionUserResponse(await permissionsRepository.createUser({ ...input, passwordHash }));
    }

    async patchUser(id: number, input: PatchPermissionUserRequest): Promise<PermissionUserResponse> {
        const currentUser = await this.ensureUserExists(id);
        if (input.username && input.username !== currentUser.username) await this.ensureUsernameIsAvailable(input.username);
        await this.ensureUserAccessesExist(input);
        return toPermissionUserResponse(await permissionsRepository.updateUser(id, input));
    }

    async patchUserPassword(id: number, input: PatchPermissionUserPasswordRequest): Promise<void> {
        await this.ensureUserExists(id);
        await permissionsRepository.updateUserPassword(id, await bcrypt.hash(input.password, 10));
    }

    async deleteUser(id: number, currentUserId: number): Promise<void> {
        if (id === currentUserId) throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Nie możesz usunąć własnego konta.');
        await this.ensureUserExists(id);
        await permissionsRepository.deleteUser(id);
    }

    private async ensureModuleExists(id: number) {
        const module = await permissionsRepository.findModuleById(id);
        if (module) return module;
        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Moduł nie istnieje.');
    }

    private async ensureModuleSlugIsAvailable(slug: string): Promise<void> {
        if (!await permissionsRepository.findModuleBySlug(slug)) return;
        throw new AppError(ErrorNames.CONFLICT, 409, 'Moduł o takim slugu już istnieje.');
    }

    private async ensureRoleExists(id: number): Promise<PermissionRoleWithAccess> {
        const role = await permissionsRepository.findRoleById(id);
        if (role) return role;
        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Rola nie istnieje.');
    }

    private async ensureRoleSlugIsAvailable(slug: string): Promise<void> {
        if (!await permissionsRepository.findRoleBySlug(slug)) return;
        throw new AppError(ErrorNames.CONFLICT, 409, 'Rola o takim slugu już istnieje.');
    }

    private ensureRoleIsEditable(role: PermissionRoleWithAccess): void {
        if (role.slug !== administratorRoleSlug) return;
        throw new AppError(ErrorNames.FORBIDDEN, 403, 'Rola Administrator jest chroniona i nie można jej edytować ani usunąć.');
    }

    private async ensureUserExists(id: number): Promise<PermissionUserWithAccess> {
        const user = await permissionsRepository.findUserById(id);
        if (user) return user;
        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Użytkownik nie istnieje.');
    }

    private async ensureUsernameIsAvailable(username: string): Promise<void> {
        if (!await permissionsRepository.findUserByUsername(username)) return;
        throw new AppError(ErrorNames.CONFLICT, 409, 'Użytkownik o takiej nazwie już istnieje.');
    }

    private async ensureModuleAccessesExist(accesses: { moduleId: number }[]): Promise<void> {
        if (new Set(accesses.map(({ moduleId }) => moduleId)).size !== accesses.length) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Każdy moduł może wystąpić tylko raz.');
        }
        const moduleIds = new Set((await permissionsRepository.findModules({ active: true })).map(({ id }) => id));
        if (accesses.some(({ moduleId }) => !moduleIds.has(moduleId))) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybrano nieistniejący lub nieaktywny moduł.');
        }
    }

    private async ensureUserAccessesExist(input: { roleId: number; departmentAccesses: { departmentId: number }[] }): Promise<void> {
        if (new Set(input.departmentAccesses.map(({ departmentId }) => departmentId)).size !== input.departmentAccesses.length) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Każdy dział może wystąpić tylko raz.');
        }
        await this.ensureRoleExists(input.roleId);
        const departmentIds = new Set((await permissionsRepository.findAccessOptions()).departments.map(({ id }) => id));
        if (input.departmentAccesses.some(({ departmentId }) => !departmentIds.has(departmentId))) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybrano nieistniejący lub nieaktywny dział.');
        }
    }
}
