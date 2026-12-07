import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductsRepository } from '../repository/products.repository.js';
import { ProductAssignmentsService } from '../services/productAssignments.service.js';
import { makeProduct, makeUser } from './products.fixtures.js';

const repository = vi.hoisted(() => ({
    findProductById: vi.fn<ProductsRepository['findProductById']>(),
    userExists: vi.fn<ProductsRepository['userExists']>(),
    setProductAssignment: vi.fn<ProductsRepository['setProductAssignment']>(),
    findOrderItemReferences: vi.fn<ProductsRepository['findOrderItemReferences']>(),
    findShortageReferences: vi.fn<ProductsRepository['findShortageReferences']>(),
}));
const broadcast = vi.hoisted(() => vi.fn());

vi.mock('../repository/products.repository.js', () => ({
    ProductsRepository: class {
        findProductById = repository.findProductById;
        userExists = repository.userExists;
        setProductAssignment = repository.setProductAssignment;
        findOrderItemReferences = repository.findOrderItemReferences;
        findShortageReferences = repository.findShortageReferences;
    },
}));
vi.mock('../sockets/productSockets.ts', () => ({ broadcastProductModified: broadcast }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new ProductAssignmentsService();
const user = makeUser();

beforeEach(() => {
    vi.resetAllMocks();
    repository.findProductById.mockResolvedValue(makeProduct({
        assignedToId: 2, assignedTo: { id: 2, username: 'operator', avatar: null },
    }));
    repository.userExists.mockResolvedValue(true);
    repository.setProductAssignment.mockImplementation(async (_id, assignedToId) => makeProduct({
        assignedToId, assignedTo: assignedToId ? { id: assignedToId, username: 'operator', avatar: null } : null,
    }));
    repository.findOrderItemReferences.mockResolvedValue([{ orderId: 2, itemId: 3 }]);
    repository.findShortageReferences.mockResolvedValue([{ departmentSlug: 'production', shortageId: 4 }]);
});

describe('ProductAssignmentsService.setSkuAssignment', () => {
    it.each([3, null])('zmienia przypisanie na %s i powiadamia powiązane widoki', async (assignedToId) => {
        const result = await service.setSkuAssignment(1, { assignedToId }, user, 'client-1');

        expect(repository.setProductAssignment).toHaveBeenCalledExactlyOnceWith(1, assignedToId);
        expect(result).toEqual({
            productId: 1,
            assignedTo: assignedToId ? { id: assignedToId, username: 'operator', avatar: null } : null,
        });
        expect(broadcast).toHaveBeenCalledExactlyOnceWith({
            productId: 1, orderItems: [{ orderId: 2, itemId: 3 }],
            shortages: [{ departmentSlug: 'production', shortageId: 4 }],
            actor: { id: 1, username: 'jan' }, options: { sourceClientId: 'client-1' },
        });
        if (assignedToId === null) expect(repository.userExists).not.toHaveBeenCalled();
        else expect(repository.userExists).toHaveBeenCalledWith(assignedToId);
    });

    it('pomija zapis i powiadomienia przy niezmienionym przypisaniu', async () => {
        await service.setSkuAssignment(1, { assignedToId: 2 }, user);

        expect(repository.setProductAssignment).not.toHaveBeenCalled();
        expect(repository.findOrderItemReferences).not.toHaveBeenCalled();
        expect(repository.findShortageReferences).not.toHaveBeenCalled();
        expect(broadcast).not.toHaveBeenCalled();
    });

    it.each([
        { reason: 'brak produktu', code: 404, setup: () => repository.findProductById.mockResolvedValue(null) },
        { reason: 'brak dostępu', code: 403, setup: () => repository.findProductById.mockResolvedValue(makeProduct({
            department: { ...makeProduct().department, slug: 'other' },
        })) },
        { reason: 'nieistniejący użytkownik', code: 400, setup: () => repository.userExists.mockResolvedValue(false) },
    ])('odrzuca zmianę bez zapisu: $reason', async ({ code, setup }) => {
        setup();

        await expect(service.setSkuAssignment(1, { assignedToId: 3 }, user)).rejects.toMatchObject({ statusCode: code });
        expect(repository.setProductAssignment).not.toHaveBeenCalled();
        expect(broadcast).not.toHaveBeenCalled();
    });

    it('nie rozsyła zmiany po błędzie zapisu przypisania', async () => {
        const error = new Error('Błąd zapisu');
        repository.setProductAssignment.mockRejectedValue(error);

        await expect(service.setSkuAssignment(1, { assignedToId: 3 }, user)).rejects.toBe(error);
        expect(broadcast).not.toHaveBeenCalled();
    });
});
