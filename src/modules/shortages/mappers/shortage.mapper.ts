import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import moment from '../../../shared/utils/formatDate.js';
import {
    shortageSourceCodes,
    type ShortageSourceCode,
} from '../constants/shortages.const.js';
import type { ShortageWithDetails } from '../repository/shortages.repository.js';
import type {
    PrintJobSkippedReason,
    ShortageResponse,
} from '../types/responses/shortages.response.types.js';

export function toShortageResponse(
    shortage: ShortageWithDetails,
    printJobSkippedReason: PrintJobSkippedReason | null = null,
): ShortageResponse {
    return {
        id: shortage.id,
        departmentId: shortage.departmentId,
        department: shortage.department,
        productId: shortage.productId,
        product: shortage.product,
        laserId: shortage.laserId,
        laser: shortage.laser,
        productName: shortage.productName,
        skuCode: shortage.skuCode,
        dimension: shortage.dimension,
        quantity: shortage.quantity,
        reason: shortage.reason,
        imagePath: shortage.imagePath,
        source: toShortageSourceCode(shortage.source),
        timestamp: shortage.timestamp,
        createdBy: shortage.createdBy,
        creatorName: shortage.creator?.username || null,
        finishedByName: shortage.finishedBy?.username || null,
        assignedToId: shortage.assignedToId,
        assignedTo: shortage.assignedTo,
        status: toStatusResponse(shortage.workflowStatus),
        isArchived: shortage.isArchived,
        cutAt: shortage.cutAt ? moment(shortage.cutAt).toISOString() : null,
        finishedAt: shortage.finishedAt
            ? moment(shortage.finishedAt).toISOString()
            : null,
        archivedAt: shortage.archivedAt
            ? moment(shortage.archivedAt).toISOString()
            : null,
        updatedAt: moment(shortage.updatedAt).toISOString(),
        printJobSkippedReason,
    };
}

function toShortageSourceCode(
    source: string | null,
): ShortageSourceCode | null {
    if (source === 'BrowserApp') return shortageSourceCodes.browserApp;
    if (source === 'MobileApp') return shortageSourceCodes.mobileApp;

    return null;
}
