import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import { assertDepartmentAccess } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { toProductAssignmentResponse } from '../mappers/product.mapper.js';
import { ProductsRepository } from '../repository/products.repository.js';
import { broadcastProductModified } from '../sockets/productSockets.ts';
import type { AppUser } from '../../../types/appUser.types.js';
import type { SetProductAssignmentRequest } from '../types/requests/products.request.types.js';
import type {
    ProductAssignmentResponse,
    ProductAssigneeResponse,
} from '../types/responses/products.response.types.js';

const productsRepository = new ProductsRepository();

export class ProductAssignmentsService {
    /** Zwraca wszystkich użytkowników dostępnych do przypisania produktu, uporządkowanych według loginu. */
    async getAssignees(): Promise<ProductAssigneeResponse[]> {
        return productsRepository.findAssignees();
    }

    /**
     * Przypisuje produkt istniejącemu użytkownikowi lub usuwa przypisanie przez null, po sprawdzeniu dostępu do działu.
     * Przy zmianie powiadamia socketami powiązane zamówienia i niearchiwalne braki; identyczne przypisanie pomija bez zapisu.
     */
    async setSkuAssignment(
        productId: number,
        input: SetProductAssignmentRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<ProductAssignmentResponse> {
        const currentProduct = await this.ensureProductExists(productId);
        assertDepartmentAccess(user, {
            department: currentProduct.department.slug,
            level: accessLevels.write,
        });
        await this.ensureUserExists(input.assignedToId);

        if (currentProduct.assignedToId === input.assignedToId) {
            return toProductAssignmentResponse(currentProduct);
        }

        const product = await productsRepository.setProductAssignment(
            productId,
            input.assignedToId,
        );
        const [orderItems, shortages] = await Promise.all([
            productsRepository.findOrderItemReferences(productId),
            productsRepository.findShortageReferences(productId),
        ]);
        broadcastProductModified({
            productId,
            orderItems,
            shortages,
            actor: toSocketActor(user),
            options: { sourceClientId },
        });

        return toProductAssignmentResponse(product);
    }

    private async ensureProductExists(id: number) {
        const product = await productsRepository.findProductById(id);
        if (product) return product;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Produkt nie istnieje.');
    }

    private async ensureUserExists(userId: number | null): Promise<void> {
        if (!userId) return;

        const exists = await productsRepository.userExists(userId);
        if (exists) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Użytkownik nie istnieje.');
    }
}
