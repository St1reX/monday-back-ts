import type { OrderContractor } from '@prisma/client';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { OrderWithDetails } from '../repository/orders.repository.js';
import type {
    OrderContractorResponse,
    OrderResponse,
} from '../types/orders.response.types.js';

export function toOrderResponse(order: OrderWithDetails): OrderResponse {
    return {
        id: order.id,
        departmentId: order.departmentId,
        department: order.department,
        contractorId: order.contractorId,
        contractor: order.contractor ? toOrderContractorResponse(order.contractor) : null,
        sourceWarehouseOrderId: order.sourceWarehouseOrderId,
        status: order.workflowStatus ? toStatusResponse(order.workflowStatus) : null,
        type: order.type,
        name: order.name,
        company: order.company,
        isArchived: order.isArchived,
        dateFrom: order.dateFrom?.toISOString() || null,
        dateTo: order.dateTo?.toISOString() || null,
        notes: order.notes,
        createdBy: order.createdBy,
        itemsCount: order._count.items,
        createdAt: order.createdAt.toISOString(),
        updatedAt: order.updatedAt.toISOString(),
    };
}

export function toOrderContractorResponse(contractor: OrderContractor): OrderContractorResponse {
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
    };
}
