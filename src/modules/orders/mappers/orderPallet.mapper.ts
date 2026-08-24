import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { OrderPalletWithDetails } from '../repository/orderPallets.repository.js';
import type { OrderPalletResponse } from '../types/orderPallets.response.types.js';

export function toOrderPalletResponse(pallet: OrderPalletWithDetails): OrderPalletResponse {
    return {
        id: pallet.id,
        warehouseOrderId: pallet.warehouseOrderId,
        ownerDepartmentId: pallet.ownerDepartmentId,
        name: pallet.name,
        type: pallet.type,
        weight: pallet.weight,
        extraWeight: pallet.extraWeight,
        manualWeightKg: pallet.manualWeightKg,
        ready: pallet.ready,
        status: toStatusResponse(pallet.workflowStatus),
        readyForTransportAt: pallet.readyForTransportAt?.toISOString() || null,
        pickedUpAt: pallet.pickedUpAt?.toISOString() || null,
        deliveredAt: pallet.deliveredAt?.toISOString() || null,
        finishedAt: pallet.finishedAt?.toISOString() || null,
        sortOrder: pallet.sortOrder,
        ownerUser: pallet.ownerUser,
        pickedUpBy: pallet.pickedUpBy,
        deliveredBy: pallet.deliveredBy,
    };
}
