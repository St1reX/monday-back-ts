import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import { printJobStatusCodes } from '../constants/printJobs.const.js';
import {
    toPrintDepartmentResponse,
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
    PrintDepartmentResponse,
    PrintJobResponse,
    PrintJobsPageResponse,
    PrintWarehouseResponse,
} from '../types/responses/printJobs.response.types.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';

const printJobsRepository = new PrintJobsRepository();

export class PrintJobsService {
    async listDepartments(): Promise<PrintDepartmentResponse[]> {
        const departments = await printJobsRepository.findDepartments();

        return departments.map(toPrintDepartmentResponse);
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
        const department = input.departmentId
            ? await this.ensureActiveDepartmentExists(input.departmentId)
            : null;
        const warehouse = input.warehouseId
            ? await this.ensureActiveWarehouseExists(input.warehouseId)
            : null;

        if (!input.skuCode && !input.filePath && !uploadedFilePath) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Podaj SKU albo plik do druku.',
            );
        }

        const printClient = await this.ensureClientExists(input.printClientId);
        if (printClient.departmentId !== department?.id || printClient.warehouseId !== warehouse?.id) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Klient druku nie jest przypisany do wybranego źródła.',
            );
        }

        const pendingStatus = await this.ensureStatusExists(printJobStatusCodes.pending);
        const productName = await this.resolveProductName(input);
        const job = await printJobsRepository.createJob({
            data: input,
            productName,
            filePath: uploadedFilePath || input.filePath || null,
            printClientId: printClient.id,
            statusId: pendingStatus.id,
        });

        return toPrintJobResponse(job);
    }

    async updateJobStatus(
        jobId: number,
        input: PatchPrintJobStatusRequest,
    ): Promise<PrintJobResponse> {
        await this.ensureJobExists(jobId);

        const status = await this.ensureStatusExists(input.status);
        const updatedJob = await printJobsRepository.updateJobStatus({
            jobId,
            statusId: status.id,
            completedAt: input.status === printJobStatusCodes.completed ? new Date() : undefined,
            claimedAt: input.status === printJobStatusCodes.claimed ? new Date() : undefined,
        });

        return toPrintJobResponse(updatedJob);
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
                department: client.department?.name || null,
                departmentSlug: client.department?.slug || null,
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
        if (job.claimedByClientId !== client.id) {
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

    private async ensureActiveDepartmentExists(id: number) {
        const department = await printJobsRepository.findActiveDepartmentById(id);
        if (department) return department;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Nie znaleziono działu.',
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
}
