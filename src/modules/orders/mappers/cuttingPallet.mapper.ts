import moment from '../../../shared/utils/date/formatDate.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { CuttingPalletWithDetails } from '../repository/cuttingPallets.repository.js';
import type { CuttingPalletResponse } from '../types/responses/cuttingPallets.response.types.js';

export function toCuttingPalletResponse(pallet: CuttingPalletWithDetails): CuttingPalletResponse {
    return {
        id: pallet.id,
        orderId: pallet.orderId,
        departmentId: pallet.departmentId,
        name: pallet.name,
        person: pallet.person,
        sortOrder: pallet.sortOrder,
        createdAt: moment(pallet.createdAt).toISOString(),
        updatedAt: moment(pallet.updatedAt).toISOString(),
        items: pallet.items.map((item) => ({
            id: item.id,
            orderItemId: item.orderItemId,
            sortOrder: item.sortOrder,
            orderItem: item.orderItem
                ? {
                    id: item.orderItem.id,
                    quantity: item.orderItem.quantity,
                    sortOrder: item.orderItem.sortOrder,
                    status: item.orderItem.workflowStatus
                        ? toStatusResponse(item.orderItem.workflowStatus)
                        : null,
                    product: item.orderItem.product,
                }
                : null,
        })),
    };
}
