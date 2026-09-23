import { env } from '../../../../config/env.js';
import {
    createIntegrationResponseError,
    integrationProviders,
    readIntegrationJsonResponse,
} from '../../../../errors/integrations.error.js';
import { AppError, ErrorNames } from '../../../../errors/errors.js';
import type {
    BaseLinkerProductDetails,
    BaseLinkerProductsDataResponse,
    BaseLinkerProductsListResponse,
    BaseLinkerRawProductDetails,
    BaseLinkerResponse,
} from './types/baselinker.types.js';

export class BaseLinkerClient {
    readonly apiUrl = env.BASELINKER_API_URL;
    readonly apiToken = env.BASELINKER_API_TOKEN;
    readonly inventoryId = env.BASELINKER_INVENTORY_ID;

    async findProductIdBySku(skuCode: string): Promise<number | null> {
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
        if (!Number.isFinite(productId)) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Nieprawidłowe ID produktu BaseLinker.');
        }

        const payload = await this.call<BaseLinkerProductsDataResponse>('getInventoryProductsData', {
            inventory_id: this.inventoryId,
            products: [productId],
        });

        return this.toProductDetails(productId, payload.products?.[productId]);
    }

    async getProductDetailsBySku(skuCode: string): Promise<BaseLinkerProductDetails | null> {
        const productId = await this.findProductIdBySku(skuCode);

        return productId ? this.getProductDetailsById(productId) : null;
    }

    private async call<TPayload>(method: string, parameters: Record<string, unknown>): Promise<TPayload> {
        this.ensureConfig();

        const response = await fetch(this.apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'X-BLToken': this.apiToken!,
            },
            body: new URLSearchParams({
                method,
                parameters: JSON.stringify(parameters),
            }),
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
    }

    private ensureConfig(): void {
        if (!this.apiToken) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje BASELINKER_API_TOKEN.');
        }

        if (!this.inventoryId) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje BASELINKER_INVENTORY_ID.');
        }
    }

    private toProductDetails(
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
}
