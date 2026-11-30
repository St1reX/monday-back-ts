import { env } from '../../../config/env.js';
import {
    createIntegrationExceptionError,
    createIntegrationResponseError,
    integrationProviders,
    readIntegrationJsonResponse,
} from '../../../errors/integrations.error.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toBaseLinkerOrderDetails, toBaseLinkerProductDetails } from './mappers/baselinker.mapper.js';
import { baseLinkerOrdersResponseSchema } from './schemas/baselinker.schema.js';
import type {
    BaseLinkerOrderDetails,
    BaseLinkerProductDetails,
    BaseLinkerProductsDataResponse,
    BaseLinkerProductsListResponse,
    BaseLinkerResponse,
} from './types/baselinker.types.js';

export class BaseLinkerClient {
    readonly apiUrl = env.BASELINKER_API_URL;
    readonly apiToken = env.BASELINKER_API_TOKEN;
    readonly inventoryId = env.BASELINKER_INVENTORY_ID;

    async getOrderDetailsById(orderId: number): Promise<BaseLinkerOrderDetails | null> {
        if (!Number.isSafeInteger(orderId) || orderId <= 0) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Nieprawidłowe ID zamówienia BaseLinker.');
        }
        const payload = await this.call<unknown>('getOrders', {
            order_id: orderId,
            get_unconfirmed_orders: false,
        });
        const result = baseLinkerOrdersResponseSchema.safeParse(payload);
        if (!result.success) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'BaseLinker zwrócił nieprawidłowe dane zamówienia lub jego pozycji.');
        }
        const order = result.data.orders.find((item) => item.order_id === orderId);
        return order ? toBaseLinkerOrderDetails(order) : null;
    }

    async findProductIdBySku(skuCode: string): Promise<number | null> {
        this.ensureInventoryConfig();
        const sku = skuCode.trim();
        if (!sku) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'SKU jest wymagane.');
        }

        const payload = await this.call<BaseLinkerProductsListResponse>('getInventoryProductsList', {
            inventory_id: this.inventoryId,
            filter_sku: sku,
        });
        const products = Object.values(payload.products || {});
        const exactMatch = products.find(
            (product) => String(product.sku || '').trim().toLowerCase() === sku.toLowerCase(),
        );
        const product = exactMatch || products[0];
        const productId = Number(product?.id);

        return Number.isFinite(productId) ? productId : null;
    }

    async getProductDetailsById(productId: number): Promise<BaseLinkerProductDetails | null> {
        this.ensureInventoryConfig();
        if (!Number.isFinite(productId)) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Nieprawidłowe ID produktu BaseLinker.');
        }

        const payload = await this.call<BaseLinkerProductsDataResponse>('getInventoryProductsData', {
            inventory_id: this.inventoryId,
            products: [productId],
        });

        return toBaseLinkerProductDetails(productId, payload.products?.[productId]);
    }

    async getProductDetailsBySku(skuCode: string): Promise<BaseLinkerProductDetails | null> {
        const productId = await this.findProductIdBySku(skuCode);
        return productId ? this.getProductDetailsById(productId) : null;
    }

    private async call<TPayload>(method: string, parameters: Record<string, unknown>): Promise<TPayload> {
        if (!this.apiToken) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje BASELINKER_API_TOKEN.');
        }
        try {
            const response = await fetch(this.apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'X-BLToken': this.apiToken,
                },
                body: new URLSearchParams({ method, parameters: JSON.stringify(parameters) }),
                signal: AbortSignal.timeout(15_000),
            });
            const payload = await readIntegrationJsonResponse(response) as BaseLinkerResponse<TPayload> | null;
            if (!response.ok || payload?.status !== 'SUCCESS') {
                throw createIntegrationResponseError({
                    provider: integrationProviders.baseLinker,
                    providerStatus: response.status,
                    payload,
                    fallbackMessage: 'BaseLinker zwrócił błąd.',
                });
            }
            return payload as TPayload;
        } catch (error) {
            throw createIntegrationExceptionError({
                provider: integrationProviders.baseLinker,
                error,
                fallbackMessage: 'Nie udało się połączyć z BaseLinker.',
            });
        }
    }

    private ensureInventoryConfig(): void {
        if (!this.inventoryId) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje BASELINKER_INVENTORY_ID.');
        }
    }
}
