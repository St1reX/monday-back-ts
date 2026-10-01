import { deleteUploadFileByPublicPath } from '../../config/multer.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { GeoapifyClient } from '../../infrastructure/integrations/geoapify/geoapify.client.js';
import { contractorCourierOptions } from './constants/contractorCouriers.const.js';
import { toContractorResponse } from './mappers/contractor.mapper.js';
import { ContractorsRepository } from './repository/contractors.repository.js';
import type {
    AddContractorRequest,
    GetContractorsQuery,
    PatchContractorRequest,
} from './types/requests/contractors.request.types.js';
import type { ContractorResponse } from './types/responses/contractors.response.types.js';
import type { ContractorCourierResponse } from './types/responses/contractors.response.types.js';

const contractorsRepository = new ContractorsRepository();
const geoapifyClient = new GeoapifyClient();

export class ContractorsService {
    async getContractors(query: GetContractorsQuery): Promise<ContractorResponse[]> {
        const contractors = await contractorsRepository.findContractors(query);

        return contractors.map(toContractorResponse);
    }

    async getContractor(id: number): Promise<ContractorResponse> {
        const contractor = await this.ensureContractorExists(id);

        return toContractorResponse(contractor);
    }

    getCourierOptions(): ContractorCourierResponse[] {
        return [...contractorCourierOptions];
    }

    async addContractor(
        input: AddContractorRequest,
        photo?: string | null,
    ): Promise<ContractorResponse> {
        await this.ensureContractorNameIsAvailable(input.name);

        const contractor = await contractorsRepository.createContractor({
            ...input,
            photo: photo || input.photo,
            ...await geoapifyClient.geocodeNewAddress(input),
        });

        return toContractorResponse(contractor);
    }

    async patchContractor(
        id: number,
        input: PatchContractorRequest,
        photo?: string | null,
    ): Promise<ContractorResponse> {
        const currentContractor = await this.ensureContractorExists(id);

        if (Object.keys(input).length === 0 && !photo) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie podano danych do aktualizacji kontrahenta.',
            );
        }

        if (input.name && input.name !== currentContractor.name) {
            await this.ensureContractorNameIsAvailable(input.name);
        }

        const contractor = await contractorsRepository.updateContractor(id, {
            ...input,
            photo: photo || input.photo,
            ...await geoapifyClient.geocodeUpdatedAddress(currentContractor, {
                ...currentContractor,
                ...input,
            }),
        });

        if (photo) {
            await deleteUploadFileByPublicPath(currentContractor.photo);
        }

        return toContractorResponse(contractor);
    }

    async deleteContractor(id: number): Promise<void> {
        const contractor = await this.ensureContractorExists(id);
        const activeOrdersCount = await contractorsRepository.countActiveOrders(contractor.id, contractor.name);

        if (activeOrdersCount > 0) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Kontrahenta można usunąć dopiero, gdy wszystkie jego zamówienia są w archiwum.',
            );
        }

        await contractorsRepository.deactivateContractor(id);
        await deleteUploadFileByPublicPath(contractor.photo);
    }

    private async ensureContractorExists(id: number) {
        const contractor = await contractorsRepository.findContractorById(id);
        if (contractor) return contractor;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Kontrahent nie istnieje.',
        );
    }

    private async ensureContractorNameIsAvailable(name: string): Promise<void> {
        const contractor = await contractorsRepository.findContractorByName(name);
        if (!contractor) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Kontrahent o takiej nazwie już istnieje.',
        );
    }
}
