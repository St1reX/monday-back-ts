import type { ProductProductionElement } from '@prisma/client';
import type { AppUser } from '../../../types/appUser.types.js';
import type { ProductWithDetails } from '../repository/products.repository.js';

export const testDate = new Date('2026-01-01T10:00:00.000Z');

export function makeUser(departmentSlugs = ['production']): AppUser {
    return {
        id: 1, username: 'jan', avatar: null, accessVersion: 1, role: null,
        access: {
            departments: departmentSlugs.map((slug, index) => ({
                departmentId: index + 1, departmentSlug: slug, departmentName: slug,
            })),
            modules: [],
        },
    };
}

export function makeElement(id = 10): ProductProductionElement {
    return {
        id, productId: 1, name: `Element ${id}`, warehousePosition: null,
        currentStock: null, quantityPerProduct: 1, dxfFilePath: `/uploads/element-${id}.dxf`,
        createdAt: testDate, updatedAt: testDate,
    };
}

export function makeProduct(overrides: Partial<ProductWithDetails> = {}): ProductWithDetails {
    return {
        id: 1,
        departmentId: 1,
        skuCode: 'SKU-1',
        model: 'Model',
        manualDimensions: null,
        manufacturing: null,
        heightCm: null,
        lengthCm: null,
        widthCm: null,
        warehousePosition: null,
        moq: null,
        currentStock: null,
        minStock: null,
        maxStock: null,
        thumbnailPath: '/uploads/photo.jpg',
        imagePath: '/uploads/photo.jpg',
        weightKg: null,
        assignedToId: null,
        createdAt: testDate,
        updatedAt: testDate,
        department: { id: 1, slug: 'production', name: 'Produkcja', shortcut: null, color: null },
        assignedTo: null,
        stats: null,
        dxfFiles: [],
        manufacturingFiles: [],
        containers: [],
        productionElements: [makeElement()],
        ...overrides,
    };
}
