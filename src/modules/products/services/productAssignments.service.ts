import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toProductAssignmentResponse } from '../mappers/product.mapper.js';
import { ProductsRepository } from '../repository/products.repository.js';
import { broadcastOrderItemUpdated } from '../../orders/sockets/orderItemSockets.js';
import { broadcastShortageUpdated } from '../../shortages/sockets/shortageSockets.js';
import type { AppUser } from '../../../types/appUser.types.js';
import type { SetProductAssignmentRequest } from '../types/products.request.types.js';
import type { ProductAssignmentResponse, ProductAssigneeResponse } from '../types/products.response.types.js';

const productsRepository = new ProductsRepository();

export class ProductAssignmentsService {
    async getAssignees(): Promise<ProductAssigneeResponse[]> {
        return productsRepository.findAssignees();
    }

    async getSkuAssignment(productId: number): Promise<ProductAssignmentResponse> {
        const product = await this.ensureProductExists(productId);

        return toProductAssignmentResponse(product);
    }

    async setSkuAssignment(
        productId: number,
        input: SetProductAssignmentRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<ProductAssignmentResponse> {
        await this.ensureProductExists(productId);
        await this.ensureUserExists(input.assignedToId);

        const product = await productsRepository.setProductAssignment(productId, input.assignedToId);
        const orderItems = await productsRepository.findOrderItemReferences(productId);
        orderItems.forEach(({ orderId, itemId }) => {
            broadcastOrderItemUpdated(orderId, itemId, user.id, { sourceClientId });
        });
        const shortages = await productsRepository.findShortageReferences(productId);
        shortages.forEach(({ departmentSlug, shortageId }) => {
            broadcastShortageUpdated(departmentSlug, shortageId, user.id, { sourceClientId });
        });

        return toProductAssignmentResponse(product);
    }

    private async ensureProductExists(id: number) {
        const product = await productsRepository.findProductById(id);
        if (product) return product;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Produkt nie istnieje.',
        );
    }

    private async ensureUserExists(userId: number | null): Promise<void> {
        if (!userId) return;

        const exists = await productsRepository.userExists(userId);
        if (exists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Użytkownik nie istnieje.',
        );
    }
}
