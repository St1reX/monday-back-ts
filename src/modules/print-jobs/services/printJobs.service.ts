import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import { printJobStatusCodes } from '../constants/printJobs.const.js';
import { shortageStatusCodes } from '../../shortages/constants/shortages.const.js';
import { broadcastShortageUpdated } from '../../shortages/sockets/shortageSockets.js';
import { warehouseItemStatusCodes } from '../../warehouse/constants/warehouse.const.js';
import {
    toPrintProductionSiteResponse,
    toPrintJobResponse,
    toPrintWarehouseResponse,
} from '../mappers/printJob.mapper.js';
import {
    type PrintClientWithContext,
    type PrintJobWithDetails,
    PrintJobsRepository,
} from '../repository/printJobs.repository.js';
import type {
    CreatePrintJobRequest,
    ListPrintJobsQuery,
    PatchPrintJobStatusRequest,
} from '../types/requests/printJobs.request.types.js';
import type {
    ClaimPrintJobsResponse,
    PrintProductionSiteResponse,
    PrintJobResponse,
    PrintJobsPageResponse,
    PrintWarehouseResponse,
} from '../types/responses/printJobs.response.types.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';

const printJobsRepository = new PrintJobsRepository();

export class PrintJobsService {
    async listProductionSites(): Promise<PrintProductionSiteResponse[]> {
        const productionSites = await printJobsRepository.findProductionSites();

        return productionSites.map(toPrintProductionSiteResponse);
    }

    async listWarehouses(): Promise<PrintWarehouseResponse[]> {
        const warehouses = await printJobsRepository.findWarehouses();

        return warehouses.map(toPrintWarehouseResponse);
    }

    async listStatuses(): Promise<StatusResponse[]> {
        const statuses = await printJobsRepository.findStatuses();

        return statuses.map(toStatusResponse);
    }

    async listJobs(query: ListPrintJobsQuery): Promise<PrintJobsPageResponse> {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const [jobs, total, statusCounts, completedToday] = await Promise.all([
            printJobsRepository.findJobs(query),
            printJobsRepository.countJobs(query),
            printJobsRepository.findJobStatusCounts(query),
            printJobsRepository.countCompletedJobsSince(query, todayStart),
        ]);

        return {
            items: jobs.map(toPrintJobResponse),
            total,
            page: query.page,
            pageSize: query.pageSize,
            summary: {
                pending: statusCounts[printJobStatusCodes.pending] || 0,
                claimed: statusCounts[printJobStatusCodes.claimed] || 0,
                completedToday,
            },
        };
    }

    async createJob(input: CreatePrintJobRequest, uploadedFilePath?: string | null): Promise<PrintJobResponse> {
        return this.createJobWithShortage(input, uploadedFilePath);
    }

    async createShortageJob(
        input: CreatePrintJobRequest,
        shortageId: number,
    ): Promise<PrintJobResponse> {
        return this.createJobWithShortage(input, null, shortageId);
    }

    private async createJobWithShortage(
        input: CreatePrintJobRequest,
        uploadedFilePath?: string | null,
        shortageId?: number,
    ): Promise<PrintJobResponse> {
        if (!input.skuCode && !input.filePath && !uploadedFilePath) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Podaj SKU albo plik do druku.',
            );
        }

        const printClient = await this.ensureActiveClientExists(input.printClientId);

        const pendingStatus = await this.ensureStatusExists(printJobStatusCodes.pending);
        const productName = await this.resolveProductName(input);
        const job = await printJobsRepository.createJob({
            data: input,
            productName,
            filePath: uploadedFilePath || input.filePath || null,
            printClientId: printClient.id,
            statusId: pendingStatus.id,
            shortageId,
        });

        return toPrintJobResponse(job);
    }

    async updateJobStatus(
        jobId: number,
        input: PatchPrintJobStatusRequest,
    ): Promise<PrintJobResponse> {
        const job = await this.ensureJobExists(jobId);

        const status = await this.ensureStatusExists(input.status);
        const linkedShortage = job.shortage;
        const completesLinkedShortage =
            input.status === printJobStatusCodes.completed &&
            job.workflowStatus.code !== printJobStatusCodes.completed &&
            linkedShortage &&
            !linkedShortage.isArchived &&
            !linkedShortage.workflowStatus.isTerminal;
        const shortageStatus = completesLinkedShortage
            ? await this.ensureShortageStatusExists(shortageStatusCodes.done)
            : null;
        const warehouseItemStatus = completesLinkedShortage &&
            shortageStatus?.isTerminal &&
            linkedShortage?.sourceWarehouseOrderItemId
            ? await this.ensureWarehouseItemStatusExists(warehouseItemStatusCodes.productionReady)
            : null;
        const result = await printJobsRepository.updateJobStatus({
            jobId,
            statusId: status.id,
            completedAt: input.status === printJobStatusCodes.completed ? new Date() : undefined,
            claimedAt: input.status === printJobStatusCodes.claimed ? new Date() : undefined,
            shortage: shortageStatus && linkedShortage
                ? {
                    id: linkedShortage.id,
                    statusId: shortageStatus.id,
                    warehouseItemStatusId: warehouseItemStatus?.id ?? null,
                }
                : undefined,
        });

        if (result.completedShortageId && linkedShortage) {
            broadcastShortageUpdated(linkedShortage.department.slug, result.completedShortageId, null);
        }

        return toPrintJobResponse(result.job);
    }

    async claimJobs(client: PrintClientWithContext): Promise<ClaimPrintJobsResponse> {
        const pendingStatus = await this.ensureStatusExists(printJobStatusCodes.pending);
        const claimedStatus = await this.ensureStatusExists(printJobStatusCodes.claimed);
        const jobs = await printJobsRepository.claimJobs({
            client,
            pendingStatusId: pendingStatus.id,
            claimedStatusId: claimedStatus.id,
        });

        return {
            client: {
                id: client.id,
                name: client.name,
                productionSite: client.productionSite?.name || null,
                productionSiteSlug: client.productionSite?.slug || null,
                warehouse: client.warehouse?.name || null,
                warehouseSlug: client.warehouse?.slug || null,
            },
            count: jobs.length,
            jobs: jobs.map(toPrintJobResponse),
        };
    }

    async completeJob(jobId: number, client: PrintClientWithContext): Promise<PrintJobResponse> {
        return this.updateClientJobStatus(jobId, printJobStatusCodes.completed, client);
    }

    async failJob(jobId: number, client: PrintClientWithContext): Promise<PrintJobResponse> {
        return this.updateClientJobStatus(jobId, printJobStatusCodes.failed, client);
    }

    private async updateClientJobStatus(
        jobId: number,
        statusCode: PatchPrintJobStatusRequest['status'],
        client: PrintClientWithContext,
    ): Promise<PrintJobResponse> {
        const job = await this.ensureJobExists(jobId);
        if (job.printClientId !== client.id) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Zadanie druku nie należy do tego klienta.',
            );
        }

        return this.updateJobStatus(jobId, { status: statusCode });
    }

    private async resolveProductName(input: CreatePrintJobRequest): Promise<string> {
        if (input.productName) return input.productName;
        if (!input.skuCode) return 'Plik do druku';

        const product = await printJobsRepository.findProductBySkuCode(input.skuCode);

        return product?.model || input.skuCode;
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

    private async ensureActiveClientExists(id: number): Promise<PrintClientWithContext> {
        const client = await this.ensureClientExists(id);
        if (client.active) return client;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Klient druku jest nieaktywny.');
    }

    private async ensureJobExists(id: number): Promise<PrintJobWithDetails> {
        const job = await printJobsRepository.findJobById(id);
        if (job) return job;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Nie znaleziono zadania druku.',
        );
    }

    private async ensureStatusExists(code: string) {
        const status = await printJobsRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status zadania druku nie istnieje.',
        );
    }

    private async ensureShortageStatusExists(code: string) {
        const status = await printJobsRepository.findShortageStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status braku nie istnieje.');
    }

    private async ensureWarehouseItemStatusExists(code: string) {
        const status = await printJobsRepository.findWarehouseItemStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status pozycji magazynowej nie istnieje.');
    }
}
