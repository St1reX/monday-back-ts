import type { Prisma } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { assertDepartmentAccess, hasModuleAccess } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { palletStatusCodes, palletStatusScope } from '../../pallets/constants/pallets.const.js';
import { driverTransportStatusCodes, driverTransportStatusScope } from '../constants/drivers.const.js';
import { toDriverTransportResponse } from '../mappers/driverTransport.mapper.js';
import { DriverTransportsRepository } from '../repository/driverTransports.repository.js';
import type {
    AddManualDriverTransportRequest,
    DriverTransportAction,
    GetDriverTransportsQuery,
} from '../types/requests/driverTransports.request.types.js';
import type { DriverTransportResponse } from '../types/responses/driverTransports.response.types.js';

const driverTransportsRepository = new DriverTransportsRepository();

export class DriverTransportsService {
    async getTransports(query: GetDriverTransportsQuery, user: AppUser): Promise<DriverTransportResponse[]> {
        return (await driverTransportsRepository.findTransports(query, user.id)).map(toDriverTransportResponse);
    }

    async getTransport(id: number): Promise<DriverTransportResponse> {
        return toDriverTransportResponse(await this.ensureTransportExists(id));
    }

    async addManualTransport(input: AddManualDriverTransportRequest, user: AppUser): Promise<DriverTransportResponse> {
        if ((input.pickupWarehouseId === null) === (input.pickupProductionSiteId === null) ||
            (input.deliveryWarehouseId === null) === (input.deliveryProductionSiteId === null)) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz dokładnie jedną lokalizację odbioru i jedną lokalizację dostawy.');
        }
        if ((input.pickupWarehouseId !== null && input.pickupWarehouseId === input.deliveryWarehouseId) ||
            (input.pickupProductionSiteId !== null && input.pickupProductionSiteId === input.deliveryProductionSiteId)) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Lokalizacje odbioru i dostawy muszą być różne.');
        }
        const { department, warehouses, productionSites } = await driverTransportsRepository.findManualTransportReferences(input);
        if (!department) throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Dział nie istnieje.');
        if (!hasModuleAccess(user, { module: modules.drivers, level: accessLevels.manage })) {
            assertDepartmentAccess(user, { department: department.slug });
        }
        const warehouseIds = [input.pickupWarehouseId, input.deliveryWarehouseId].filter((id) => id !== null);
        const siteIds = [input.pickupProductionSiteId, input.deliveryProductionSiteId].filter((id) => id !== null);
        if (warehouseIds.some((id) => !warehouses.some((warehouse) => warehouse.id === id)) ||
            siteIds.some((id) => !productionSites.some((site) => site.id === id))) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Lokalizacja odbioru lub dostawy nie istnieje.');
        }
        if (department.active !== 1 || warehouses.some((warehouse) => warehouse.active !== 1)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wybierz aktywny dział i aktywne lokalizacje.');
        }
        const transport = await driverTransportsRepository.createManualTransport(input, user.id);
        if (!transport) throw new AppError(ErrorNames.CONFLICT, 409, 'Brakuje aktywnego statusu pending dla transportów.');
        return toDriverTransportResponse(transport);
    }

    async performAction(id: number, action: DriverTransportAction, user: AppUser): Promise<DriverTransportResponse> {
        if (user.role?.slug !== 'driver') {
            throw new AppError(ErrorNames.FORBIDDEN, 403, 'Tę akcję może wykonać wyłącznie kierowca.');
        }
        const transport = await driverTransportsRepository.withTransportTransaction(id, async (transaction) => {
            const current = await this.ensureTransportExists(id, transaction);
            if (action === 'accept') {
                // Replays return the latest state without changing the original action timestamp.
                if (current.driverId === user.id && current.acceptedAt) return current;
                if (current.driverId !== null) throw new AppError(ErrorNames.CONFLICT, 409, 'Transport został już przyjęty przez innego kierowcę.');
                if (current.workflowStatus.code !== driverTransportStatusCodes.pending) {
                    throw new AppError(ErrorNames.CONFLICT, 409, 'Przyjąć można wyłącznie oczekujący transport.');
                }
                const status = await this.ensureStatusExists(transaction, driverTransportStatusScope, driverTransportStatusCodes.accepted);
                return driverTransportsRepository.updateTransport(transaction, id, { statusId: status.id, driverId: user.id, acceptedAt: new Date() });
            }
            if (current.driverId !== user.id) {
                throw new AppError(ErrorNames.FORBIDDEN, 403, 'Transport może obsługiwać tylko przypisany kierowca.');
            }
            if (action === 'pickup' ? current.pickedUpAt !== null : current.deliveredAt !== null) return current;
            const isPickup = action === 'pickup';
            const expectedCode = isPickup ? driverTransportStatusCodes.accepted : driverTransportStatusCodes.pickedUp;
            if (current.workflowStatus.code !== expectedCode) {
                throw new AppError(ErrorNames.CONFLICT, 409, isPickup ? 'Najpierw przyjmij transport.' : 'Najpierw potwierdź odbiór transportu.');
            }
            if ((current.source === 'automatic' && current.pallets.length === 0) ||
                (current.source === 'manual' && current.pallets.length !== 0)) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Skład transportu jest nieprawidłowy.');
            }
            const nextCode = isPickup ? driverTransportStatusCodes.pickedUp : driverTransportStatusCodes.delivered;
            const status = await this.ensureStatusExists(transaction, driverTransportStatusScope, nextCode);
            const now = new Date();
            if (current.pallets.length > 0) {
                const expectedPalletCode = isPickup ? palletStatusCodes.waitingForDriverPickup : palletStatusCodes.pickedUpByDriver;
                const expectedStatus = await this.ensureStatusExists(transaction, palletStatusScope, expectedPalletCode);
                const nextPalletCode = isPickup ? palletStatusCodes.pickedUpByDriver : palletStatusCodes.deliveredByDriver;
                const nextStatus = await this.ensureStatusExists(transaction, palletStatusScope, nextPalletCode);
                const changed = await driverTransportsRepository.updateTransportPallets(transaction, id, expectedStatus.id, {
                    statusId: nextStatus.id,
                    ...(isPickup ? { pickedUpAt: now, pickedUpById: user.id } : { deliveredAt: now, deliveredById: user.id }),
                });
                if (changed !== current.pallets.length) {
                    throw new AppError(ErrorNames.CONFLICT, 409, 'Statusy palet nie pozwalają potwierdzić całego transportu.');
                }
            }
            return driverTransportsRepository.updateTransport(transaction, id, {
                statusId: status.id,
                ...(isPickup ? { pickedUpAt: now } : { deliveredAt: now }),
            });
        });
        return toDriverTransportResponse(transport);
    }

    private async ensureTransportExists(id: number, transaction?: Prisma.TransactionClient) {
        const transport = await driverTransportsRepository.findTransportById(id, transaction);
        if (transport) return transport;
        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Transport nie istnieje.');
    }

    private async ensureStatusExists(transaction: Prisma.TransactionClient, scope: string, code: string) {
        const status = await driverTransportsRepository.findStatus(transaction, scope, code);
        if (status) return status;
        throw new AppError(ErrorNames.CONFLICT, 409, `Brakuje aktywnego statusu ${code} w zakresie ${scope}.`);
    }
}
