import { AppError, ErrorNames } from '../../errors/errors.js';
import { deleteUploadFileByPublicPath } from '../../config/multer.js';
import type { UploadedFile } from '../../types/upload.types.js';
import { getAutomaticMaterialRollLaserName } from './constants/materialInventory.constants.js';
import { toMaterialRollResponse } from './mappers/materialRoll.mapper.js';
import { MaterialInventoryRepository } from './repository/materialInventory.repository.js';
import type {
    AddRollRequest,
    GetRollsQuery,
    InstallRollRequest,
    PatchRollRequest,
} from './types/requests/materialInventory.request.types.js';
import type { MaterialRollResponse } from './types/responses/materialInventory.response.types.js';

const materialInventoryRepository = new MaterialInventoryRepository();

export class MaterialInventoryService {
    async getRolls(query: GetRollsQuery): Promise<MaterialRollResponse[]> {
        const rolls = await materialInventoryRepository.findRolls(query.archived);

        return rolls.map(toMaterialRollResponse);
    }

    async addRoll(input: AddRollRequest): Promise<MaterialRollResponse> {
        let assignedMachineId = input.assignedMachineId;
        if (assignedMachineId !== undefined) {
            await this.ensureActiveMachineExists(assignedMachineId);
        } else {
            const laserName = getAutomaticMaterialRollLaserName(input.width, input.hardness);
            const laser = await materialInventoryRepository.findActiveLaserByName(laserName);
            if (!laser) {
                throw new AppError(ErrorNames.BAD_REQUEST, 400, `Brak aktywnego lasera „${laserName}” wymaganego do przypisania wałka.`);
            }
            assignedMachineId = laser.id;
        }

        const roll = await materialInventoryRepository.createRoll({ ...input, assignedMachineId });

        return toMaterialRollResponse(roll);
    }

    async patchRoll(id: number, input: PatchRollRequest): Promise<MaterialRollResponse> {
        const currentRoll = await this.ensureRollExists(id);

        if (Object.keys(input).length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie podano danych do aktualizacji wałka.',
            );
        }

        if (input.assignedMachineId !== undefined && input.assignedMachineId !== currentRoll.assignedMachineId) {
            await this.ensureActiveMachineExists(input.assignedMachineId);
        }

        const roll = await materialInventoryRepository.updateRoll(id, input);

        return toMaterialRollResponse(roll);
    }

    async deleteRoll(id: number): Promise<void> {
        const roll = await this.ensureRollExists(id);
        if (roll.installedMachineId !== null) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Założony wałek można wyłącznie zarchiwizować.',
            );
        }
        await materialInventoryRepository.deleteRoll(id);
        await deleteUploadFileByPublicPath(roll.documentPath);
    }

    async archiveRoll(id: number): Promise<MaterialRollResponse> {
        const roll = await this.ensureRollExists(id);
        if (roll.archivedAt) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wałek jest już w archiwum.');
        }

        return toMaterialRollResponse(await materialInventoryRepository.archiveRoll(id));
    }

    async unarchiveRoll(id: number): Promise<MaterialRollResponse> {
        const roll = await this.ensureRollExists(id);
        if (!roll.archivedAt) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wałek nie jest zarchiwizowany.');
        }

        return toMaterialRollResponse(await materialInventoryRepository.unarchiveRoll(id));
    }

    async uploadDocument(id: number, document: UploadedFile): Promise<MaterialRollResponse> {
        const roll = await this.ensureRollExists(id);
        const updatedRoll = await materialInventoryRepository.updateDocument(id, {
            documentPath: document.filePath,
            documentOriginalName: document.originalName ?? null,
        });

        await deleteUploadFileByPublicPath(roll.documentPath);

        return toMaterialRollResponse(updatedRoll);
    }

    async deleteDocument(id: number): Promise<MaterialRollResponse> {
        const roll = await this.ensureRollExists(id);
        const updatedRoll = await materialInventoryRepository.updateDocument(id, {
            documentPath: null,
            documentOriginalName: null,
        });

        await deleteUploadFileByPublicPath(roll.documentPath);

        return toMaterialRollResponse(updatedRoll);
    }

    async installRoll(id: number, input: InstallRollRequest): Promise<MaterialRollResponse> {
        const roll = await this.ensureRollExists(id);

        if (roll.archivedAt) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można założyć zarchiwizowanego wałka.');
        }

        if (roll.installedMachineId !== null) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Wałek jest już założony.',
            );
        }

        await this.ensureActiveMachineExists(input.installedMachineId);

        if (!input.isPartial) {
            const installedRoll = await materialInventoryRepository.installRoll(
                id,
                {
                    installedMachineId: input.installedMachineId,
                    installDate: input.installDate,
                    installedAt: new Date(),
                    partialInstall: false,
                    originalWeightBeforePartial: null,
                },
            );

            return toMaterialRollResponse(installedRoll);
        }

        if (!input.partialWeight) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Podaj wagę częściowego założenia wałka.',
            );
        }

        if (input.partialWeight >= roll.weight) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Waga częściowa musi być mniejsza od aktualnej wagi wałka.',
            );
        }

        const installedRoll = await materialInventoryRepository.installRollPartially({
            sourceRollId: id,
            sourceWeight: roll.weight - input.partialWeight,
            installedRoll: {
                number: roll.number,
                receivedDate: roll.receivedDate,
                weight: input.partialWeight,
                width: roll.width,
                thickness: roll.thickness,
                grade: roll.grade,
                hardness: roll.hardness,
                assignedMachineId: roll.assignedMachineId,
                installedMachineId: input.installedMachineId,
                installDate: input.installDate,
                installedAt: new Date(),
                partialInstall: true,
                originalWeightBeforePartial: roll.weight,
            },
        });

        return toMaterialRollResponse(installedRoll);
    }

    private async ensureRollExists(id: number) {
        const roll = await materialInventoryRepository.findRollById(id);
        if (roll) return roll;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Wałek nie istnieje.',
        );
    }

    private async ensureActiveMachineExists(assignedMachineId: number): Promise<void> {
        const exists = await materialInventoryRepository.activeMachineExists(assignedMachineId);
        if (exists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Aktywna maszyna nie istnieje.',
        );
    }
}
