import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import moment from '../../../shared/utils/date/formatDate.js';
import { printJobStatusCodes } from '../constants/printJobs.const.js';
import type {
    PrintClientWithContext,
    PrintProductionSiteWithClientCount,
    PrintJobWithDetails,
    PrintWarehouseWithClientCount,
} from '../repository/printJobs.repository.js';
import type {
    PrintClientResponse,
    PrintProductionSiteResponse,
    PrintJobResponse,
    PrintWarehouseResponse,
} from '../types/responses/printJobs.response.types.js';

type PrintClientCounts = {
    jobsCount: number;
    pendingCount: number;
    claimedCount: number;
    completedCount: number;
    failedCount: number;
};

export function toPrintProductionSiteResponse(
    productionSite: PrintProductionSiteWithClientCount,
): PrintProductionSiteResponse {
    return {
        id: productionSite.id,
        slug: productionSite.slug,
        name: productionSite.name,
        clientsCount: productionSite._count.printClients,
    };
}

export function toPrintWarehouseResponse(
    warehouse: PrintWarehouseWithClientCount,
): PrintWarehouseResponse {
    return {
        id: warehouse.id,
        slug: warehouse.slug,
        name: warehouse.name,
        shortcut: warehouse.shortcut,
        street: warehouse.street,
        buildingNumber: warehouse.buildingNumber,
        city: warehouse.city,
        postalCode: warehouse.postalCode,
        countryCode: warehouse.countryCode,
        active: Boolean(warehouse.active),
        clientsCount: warehouse._count.printClients,
    };
}

export function toPrintClientResponse(
    client: PrintClientWithContext,
    counts: PrintClientCounts,
): PrintClientResponse {
    return {
        id: client.id,
        name: client.name,
        apiKey: client.apiKey,
        active: Boolean(client.active),
        productionSite: client.productionSite
            ? {
                  id: client.productionSite.id,
                  slug: client.productionSite.slug,
                  name: client.productionSite.name,
              }
            : null,
        warehouse: client.warehouse
            ? {
                  id: client.warehouse.id,
                  slug: client.warehouse.slug,
                  name: client.warehouse.name,
                  shortcut: client.warehouse.shortcut,
                  street: client.warehouse.street,
                  buildingNumber: client.warehouse.buildingNumber,
                  city: client.warehouse.city,
                  postalCode: client.warehouse.postalCode,
                  countryCode: client.warehouse.countryCode,
                  active: Boolean(client.warehouse.active),
              }
            : null,
        ...counts,
        createdAt: moment(client.createdAt).toISOString(),
        updatedAt: moment(client.updatedAt).toISOString(),
    };
}

export function toPrintJobResponse(job: PrintJobWithDetails): PrintJobResponse {
    return {
        id: job.id,
        printClientId: job.printClientId,
        printClientName: job.printClient.name,
        printClientProductionSiteName: job.printClient.productionSite?.name || null,
        printClientWarehouseName: job.printClient.warehouse?.name || null,
        skuCode: job.skuCode,
        productName: job.productName,
        quantity: job.quantity,
        isColor: Boolean(job.isColor),
        printSize: job.printSize,
        filePath: job.filePath,
        status: toStatusResponse(job.workflowStatus),
        claimedAt: job.claimedAt ? moment(job.claimedAt).toISOString() : null,
        completedAt: job.completedAt
            ? moment(job.completedAt).toISOString()
            : null,
        createdAt: moment(job.createdAt).toISOString(),
        updatedAt: moment(job.updatedAt).toISOString(),
    };
}

export function toPrintClientCounts(
    statusCounts: Record<string, number>,
): PrintClientCounts {
    return {
        jobsCount: Object.values(statusCounts).reduce(
            (sum, count) => sum + count,
            0,
        ),
        pendingCount: statusCounts[printJobStatusCodes.pending] || 0,
        claimedCount: statusCounts[printJobStatusCodes.claimed] || 0,
        completedCount: statusCounts[printJobStatusCodes.completed] || 0,
        failedCount: statusCounts[printJobStatusCodes.failed] || 0,
    };
}
