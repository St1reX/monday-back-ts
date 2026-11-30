import type {
    BaseLinkerOrderDetails,
    BaseLinkerProductDetails,
    BaseLinkerRawOrder,
    BaseLinkerRawProductDetails,
} from '../types/baselinker.types.js';

export function toBaseLinkerProductDetails(
    productId: number,
    product?: BaseLinkerRawProductDetails,
): BaseLinkerProductDetails | null {
    if (!product) return null;

    return {
        baselinkerProductId: productId,
        sku: product.sku || null,
        weightKg: Number(product.weight),
        heightCm: Number(product.height),
        widthCm: Number(product.width),
        lengthCm: Number(product.length),
        raw: product,
    };
}

export function toBaseLinkerOrderDetails(order: BaseLinkerRawOrder): BaseLinkerOrderDetails {
    return {
        baselinkerOrderId: order.order_id,
        products: order.products.map(({ sku, quantity }) => ({ skuCode: sku, quantity })),
    };
}
