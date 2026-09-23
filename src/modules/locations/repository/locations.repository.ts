import type { ProductionSite, Warehouse } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddLocationRequest,
    GetLocationsQuery,
    PatchLocationRequest,
} from '../types/requests/locations.request.types.js';

export class LocationsRepository {
    async findWarehouses(query: GetLocationsQuery): Promise<Warehouse[]> {
        return prisma.warehouse.findMany({
            where: { active: query.active ? 1 : 0 },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
        });
    }

    async findWarehouseById(id: number): Promise<Warehouse | null> {
        return prisma.warehouse.findUnique({ where: { id } });
    }

    async findWarehouseBySlug(slug: string): Promise<Warehouse | null> {
        return prisma.warehouse.findUnique({ where: { slug } });
    }

    async createWarehouse(data: AddLocationRequest): Promise<Warehouse> {
        return prisma.warehouse.create({
            data: {
                slug: data.slug,
                name: data.name,
                shortcut: data.shortcut || null,
                street: data.street || null,
                buildingNumber: data.buildingNumber || null,
                city: data.city || null,
                postalCode: data.postalCode || null,
                countryCode: data.countryCode || 'PL',
                latitude: data.latitude ?? null,
                longitude: data.longitude ?? null,
                active: data.active === false ? 0 : 1,
            },
        });
    }

    async updateWarehouse(id: number, data: PatchLocationRequest): Promise<Warehouse> {
        return prisma.warehouse.update({
            where: { id },
            data: {
                slug: data.slug,
                name: data.name,
                shortcut: data.shortcut,
                street: data.street,
                buildingNumber: data.buildingNumber,
                city: data.city,
                postalCode: data.postalCode,
                countryCode: data.countryCode,
                latitude: data.latitude,
                longitude: data.longitude,
                active: data.active === undefined ? undefined : data.active ? 1 : 0,
            },
        });
    }

    async deactivateWarehouse(id: number): Promise<void> {
        await prisma.warehouse.update({
            where: { id },
            data: { active: 0 },
        });
    }

    async findProductionSites(query: GetLocationsQuery): Promise<ProductionSite[]> {
        return prisma.productionSite.findMany({
            where: { active: query.active ? 1 : 0 },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
        });
    }

    async findProductionSiteById(id: number): Promise<ProductionSite | null> {
        return prisma.productionSite.findUnique({ where: { id } });
    }

    async findProductionSiteBySlug(slug: string): Promise<ProductionSite | null> {
        return prisma.productionSite.findUnique({ where: { slug } });
    }

    async createProductionSite(data: AddLocationRequest): Promise<ProductionSite> {
        return prisma.productionSite.create({
            data: {
                slug: data.slug,
                name: data.name,
                shortcut: data.shortcut || null,
                street: data.street || null,
                buildingNumber: data.buildingNumber || null,
                city: data.city || null,
                postalCode: data.postalCode || null,
                countryCode: data.countryCode || 'PL',
                latitude: data.latitude ?? null,
                longitude: data.longitude ?? null,
                active: data.active === false ? 0 : 1,
            },
        });
    }

    async updateProductionSite(id: number, data: PatchLocationRequest): Promise<ProductionSite> {
        return prisma.productionSite.update({
            where: { id },
            data: {
                slug: data.slug,
                name: data.name,
                shortcut: data.shortcut,
                street: data.street,
                buildingNumber: data.buildingNumber,
                city: data.city,
                postalCode: data.postalCode,
                countryCode: data.countryCode,
                latitude: data.latitude,
                longitude: data.longitude,
                active: data.active === undefined ? undefined : data.active ? 1 : 0,
            },
        });
    }

    async deactivateProductionSite(id: number): Promise<void> {
        await prisma.productionSite.update({
            where: { id },
            data: { active: 0 },
        });
    }
}
