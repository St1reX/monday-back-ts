import { randomBytes } from 'node:crypto';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import {
    toPrintClientCounts,
    toPrintClientResponse,
    toPrintJobResponse,
} from '../mappers/printJob.mapper.js';
import {
    type PrintClientWithContext,
    PrintJobsRepository,
} from '../repository/printJobs.repository.js';
import type { CreatePrintClientRequest } from '../types/requests/printJobs.request.types.js';
import type {
    PrintClientResponse,
    PrintJobResponse,
} from '../types/responses/printJobs.response.types.js';

const printJobsRepository = new PrintJobsRepository();

export class PrintClientsService {
    /** Zwraca aktywnych klientów druku wraz z lokalizacjami i licznikami zadań według statusów. */
    async listClients(): Promise<PrintClientResponse[]> {
        const clients = await printJobsRepository.findClients();

        return Promise.all(clients.map(async (client) =>
            toPrintClientResponse(client, await this.getClientCounts(client.id)),
        ));
    }

    /** Zwraca klienta, także nieaktywnego, z lokalizacją i licznikami zadań; brak klienta zgłasza jako błąd. */
    async getClient(id: number): Promise<PrintClientResponse> {
        const client = await this.ensureClientExists(id);

        return toPrintClientResponse(client, await this.getClientCounts(client.id));
    }

    /** Tworzy aktywnego klienta dla wskazanego zakładu lub aktywnego magazynu, generując losowy klucz API i domyślną nazwę. */
    async createClient(input: CreatePrintClientRequest): Promise<PrintClientResponse> {
        const productionSite = input.productionSiteId
            ? await this.ensureProductionSiteExists(input.productionSiteId)
            : null;
        const warehouse = input.warehouseId
            ? await this.ensureActiveWarehouseExists(input.warehouseId)
            : null;
        const client = await printJobsRepository.createClient({
            productionSiteId: productionSite?.id,
            warehouseId: warehouse?.id,
            name: input.name || `${productionSite?.name || warehouse?.name} print`,
            apiKey: this.generateApiKey(),
        });

        return toPrintClientResponse(client, {
            jobsCount: 0,
            pendingCount: 0,
            claimedCount: 0,
            completedCount: 0,
            failedCount: 0,
        });
    }

    /** Dezaktywuje klienta, zachowując jego rekord, klucz API i historię zadań w bazie. */
    async deleteClient(id: number): Promise<void> {
        await this.ensureClientExists(id);
        await printJobsRepository.deactivateClient(id);
    }

    /** Zwraca historię zadań istniejącego klienta, także nieaktywnego, od najnowszych. */
    async listClientJobs(clientId: number): Promise<PrintJobResponse[]> {
        await this.ensureClientExists(clientId);

        const jobs = await printJobsRepository.findJobsByClientId(clientId);

        return jobs.map(toPrintJobResponse);
    }

    private generateApiKey(): string {
        return `print_${randomBytes(18).toString('hex')}`;
    }

    private async getClientCounts(clientId: number) {
        const statusCounts = await printJobsRepository.findClientStatusCounts(clientId);

        return toPrintClientCounts(statusCounts);
    }

    private async ensureProductionSiteExists(id: number) {
        const productionSite = await printJobsRepository.findProductionSiteById(id);
        if (productionSite) return productionSite;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Nie znaleziono zakładu produkcyjnego.',
        );
    }

    private async ensureActiveWarehouseExists(id: number) {
        const warehouse = await printJobsRepository.findActiveWarehouseById(id);
        if (warehouse) return warehouse;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Nie znaleziono magazynu.',
        );
    }

    private async ensureClientExists(id: number): Promise<PrintClientWithContext> {
        const client = await printJobsRepository.findClientById(id);
        if (client) return client;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Nie znaleziono klienta druku.',
        );
    }
}
