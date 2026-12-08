import type { OrderContractor } from '@prisma/client';
import moment from '../../../shared/utils/date/formatDate.js';
import { contractorCourierLabels } from '../../contractors/constants/contractorCouriers.const.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { OrderWithDetails } from '../repository/orders.repository.js';
import type {
    OrderContractorResponse,
    OrderResponse,
} from '../types/responses/orders.response.types.js';

export function toOrderResponse(order: OrderWithDetails): OrderResponse {
    return {
        id: order.id,
        departmentId: order.departmentId,
        department: order.department,
        contractorId: order.contractorId,
        contractor: order.contractor
            ? toOrderContractorResponse(order.contractor)
            : null,
        sourceWarehouseOrderId: order.sourceWarehouseOrderId,
        sourceWarehouseOrderType: order.sourceWarehouseOrder?.orderType ?? null,
        sourceWarehouseOrderNoContainers: order.sourceWarehouseOrder?.noContainers ?? false,
        status: order.workflowStatus
            ? toStatusResponse(order.workflowStatus)
            : null,
        type: order.type,
        name: order.name,
        company: order.contractor?.name ?? order.company,
        isArchived: order.isArchived,
        dateFrom: order.dateFrom ? moment(order.dateFrom).toISOString() : null,
        dateTo: order.dateTo ? moment(order.dateTo).toISOString() : null,
        notes: order.notes,
        itemsCount: order._count.items,
        createdAt: moment(order.createdAt).toISOString(),
        updatedAt: moment(order.updatedAt).toISOString(),
    };
}

export function toOrderContractorResponse(
    contractor: OrderContractor,
): OrderContractorResponse {
    return {
        id: contractor.id,
        name: contractor.name,
        photo: contractor.photo,
        email: contractor.email,
        phone: contractor.phone,
        street: contractor.street,
        buildingNumber: contractor.buildingNumber,
        city: contractor.city,
        postalCode: contractor.postalCode,
        country: contractor.country,
        preferredCourier: contractor.preferredCourier,
        preferredCourierLabel:
            contractorCourierLabels[contractor.preferredCourier],
    };
}

export function toReadyForWarehouseErrorMessage(input: {
    hasItems: boolean;
    notReadyItems: number;
    unassignedItems: number;
    notReadyPallets: number;
}): string {
    if (!input.hasItems) return 'Nie można zgłosić zamówienia bez pozycji.';

    const reasons: string[] = [];
    if (input.notReadyItems > 0) {
        reasons.push(
            `${input.notReadyItems} ${
                input.notReadyItems === 1
                    ? 'pozycja nie ma terminalnego statusu'
                    : 'pozycji nie ma terminalnego statusu'
            }`,
        );
    }
    if (input.unassignedItems > 0) {
        reasons.push(
            `${input.unassignedItems} ${
                input.unassignedItems === 1
                    ? 'pozycja nie jest przypisana do palety'
                    : 'pozycji nie jest przypisanych do palety'
            }`,
        );
    }
    if (input.notReadyPallets > 0) {
        reasons.push(
            `${input.notReadyPallets} ${
                input.notReadyPallets === 1
                    ? 'paleta nie jest zgłoszona do odbioru'
                    : 'palet nie jest zgłoszonych do odbioru'
            }`,
        );
    }

    return `Nie można zgłosić zamówienia na magazyn: ${reasons.join(', ')}.`;
}
