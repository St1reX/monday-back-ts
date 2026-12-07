import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WarehousePublicRepository } from '../repository/warehousePublic.repository.js';
import { WarehousePublicService } from '../services/warehousePublic.service.js';
import { makePublicOrder } from './warehouse.fixtures.js';

const repository = vi.hoisted(() => ({ findOrderByPublicToken: vi.fn<WarehousePublicRepository['findOrderByPublicToken']>() }));
vi.mock('../repository/warehousePublic.repository.js', () => ({ WarehousePublicRepository: class { findOrderByPublicToken = repository.findOrderByPublicToken; } }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new WarehousePublicService();
beforeEach(() => vi.resetAllMocks());

describe('WarehousePublicService.getOrder', () => {
    it('normalizuje token i zwraca publiczny widok bez ID użytkownika i tokenu', async () => {
        repository.findOrderByPublicToken.mockResolvedValue(makePublicOrder());
        const result = await service.getOrder('PUBLIC-TOKEN');
        expect(repository.findOrderByPublicToken).toHaveBeenCalledExactlyOnceWith('public-token');
        expect(result).toMatchObject({ orderNumber: 'MAG-20' });
        expect(result).not.toHaveProperty('createdBy');
        expect(result).not.toHaveProperty('publicShareToken');
    });

    it('nieznany token zwraca 404', async () => {
        repository.findOrderByPublicToken.mockResolvedValue(null);
        await expect(service.getOrder('unknown')).rejects.toMatchObject({ statusCode: 404 });
    });
});
