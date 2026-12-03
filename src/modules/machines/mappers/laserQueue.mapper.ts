import type {
    LaserOrderItemWithDetails,
    LaserShortageWithDetails,
} from '../repository/machines.repository.js';
import type {
    LaserQueueItemResponse,
    LaserQueueProductResponse,
} from '../types/responses/machines.response.types.js';
import moment from '../../../shared/utils/date/formatDate.js';
import { laserQueueItemSources } from '../constants/lasers.const.js';

export function toLaserOrderItemQueueResponse(
    item: LaserOrderItemWithDetails,
): LaserQueueItemResponse {
    const warehouseOrder =
        item.sourceWarehouseOrderItem?.warehouseOrder ||
        item.order.sourceWarehouseOrder;

    return {
        id: item.id,
        source: laserQueueItemSources.orderItem,
        product: toLaserQueueProductResponse(item.product),
        department: item.order.department,
        quantity: item.quantity,
        laserId: item.laserId,
        order: {
            id: item.order.id,
            name: item.order.name,
            dateTo: item.order.dateTo
                ? moment(item.order.dateTo).toISOString()
                : null,
        },
        warehouseOrder: warehouseOrder
            ? {
                  id: warehouseOrder.id,
                  orderNumber: warehouseOrder.orderNumber,
                  company: warehouseOrder.contractor?.name ?? null,
                  dateTo: warehouseOrder.dateTo
                      ? moment(warehouseOrder.dateTo).toISOString()
                      : null,
              }
            : null,
        sourceWarehouseOrderItemId: item.sourceWarehouseOrderItemId,
        cutAt: item.cutAt ? moment(item.cutAt).toISOString() : null,
        updatedAt: moment(item.updatedAt).toISOString(),
    };
}

export function toLaserShortageQueueResponse(
    shortage: LaserShortageWithDetails,
): LaserQueueItemResponse {
    return {
        id: shortage.id,
        source: laserQueueItemSources.shortage,
        product: toLaserQueueProductResponse(shortage.product, {
            model: shortage.productName,
            skuCode: shortage.skuCode,
            manualDimensions: shortage.dimension,
            imagePath: shortage.imagePath,
        }),
        department: shortage.department,
        quantity: shortage.quantity,
        laserId: shortage.laserId,
        order: {
            id: null,
            name: null,
            dateTo: null,
        },
        warehouseOrder: null,
        sourceWarehouseOrderItemId: null,
        cutAt:
            shortage.cutAt || shortage.finishedAt
                ? moment(shortage.cutAt || shortage.finishedAt).toISOString()
                : null,
        updatedAt: moment(shortage.updatedAt).toISOString(),
    };
}

function toLaserQueueProductResponse(
    product:
        | LaserOrderItemWithDetails['product']
        | LaserShortageWithDetails['product'],
    fallback: {
        model?: string | null;
        skuCode?: string | null;
        manualDimensions?: string | null;
        imagePath?: string | null;
    } = {},
): LaserQueueProductResponse {
    return {
        id: product?.id || null,
        skuCode: product?.skuCode || fallback.skuCode || null,
        model: product?.model || fallback.model || null,
        manualDimensions:
            product?.manualDimensions || fallback.manualDimensions || null,
        thumbnailPath: product?.thumbnailPath || null,
        imagePath: fallback.imagePath || product?.imagePath || null,
        dxfFiles: (product?.dxfFiles || []).map((file) => ({
            id: file.id,
            filePath: file.filePath,
            originalName: file.originalName,
            createdAt: moment(file.createdAt).toISOString(),
        })),
        manufacturingFiles: (product?.manufacturingFiles || []).map((file) => ({
            id: file.id,
            filePath: file.filePath,
            originalName: file.originalName,
            createdAt: moment(file.createdAt).toISOString(),
        })),
        productionElements: (product?.productionElements || []).map((element) => ({
            id: element.id,
            name: element.name,
            quantityPerProduct: element.quantityPerProduct,
            dxfFilePath: element.dxfFilePath,
        })),
    };
}
