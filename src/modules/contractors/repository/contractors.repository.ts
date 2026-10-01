import type { OrderContractor } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddContractorRequest,
    GetContractorsQuery,
    PatchContractorRequest,
} from '../types/requests/contractors.request.types.js';
import { contractorCouriers } from '../constants/contractorCouriers.const.js';
import type { GeocodedCoordinates } from '../../../infrastructure/integrations/geoapify/types/geoapify.types.js';

type AddContractorData = AddContractorRequest & GeocodedCoordinates;
type PatchContractorData = PatchContractorRequest & GeocodedCoordinates;

export class ContractorsRepository {
    async findContractors(query: GetContractorsQuery): Promise<OrderContractor[]> {
        return prisma.orderContractor.findMany({
            where: {
                active: query.active,
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    async findContractorById(id: number): Promise<OrderContractor | null> {
        return prisma.orderContractor.findUnique({
            where: { id },
        });
    }

    async findContractorByName(name: string): Promise<OrderContractor | null> {
        return prisma.orderContractor.findUnique({
            where: { name },
        });
    }

    async countActiveOrders(id: number, name: string): Promise<number> {
        const [departmentOrders, warehouseOrders] = await Promise.all([
            prisma.order.count({
                where: {
                    contractorId: id,
                    isArchived: false,
                },
            }),
            prisma.warehouseOrder.count({
                where: {
                    company: name,
                    archivedAt: null,
                },
            }),
        ]);

        return departmentOrders + warehouseOrders;
    }

    async createContractor(data: AddContractorData): Promise<OrderContractor> {
        return prisma.orderContractor.create({
            data: {
                name: data.name,
                photo: data.photo || null,
                email: data.email || null,
                phone: data.phone || null,
                street: data.street || null,
                buildingNumber: data.buildingNumber || null,
                city: data.city || null,
                postalCode: data.postalCode || null,
                country: data.country || 'PL',
                latitude: data.latitude,
                longitude: data.longitude,
                preferredCourier: data.preferredCourier || contractorCouriers.gls,
                active: data.active ?? true,
                sortOrder: data.sortOrder ?? 0,
            },
        });
    }

    async updateContractor(id: number, data: PatchContractorData): Promise<OrderContractor> {
        return prisma.orderContractor.update({
            where: { id },
            data,
        });
    }

    async deactivateContractor(id: number): Promise<void> {
        await prisma.orderContractor.update({
            where: { id },
            data: { active: false },
        });
    }
}
