import type { Prisma } from '@prisma/client';

import { driverTransportSocketEvents } from '../sockets/driversSocketEvents.const.js';
import { DriverTransportCreationService } from './driverTransportCreation.service.js';
import { DriverTransportCargoRepository } from '../repository/driverTransportCargo.repository.js';
import {
    toDriverCargoOrderResponse,
    toDriverTransportCargoResponse,
} from '../mappers/driverTransportCargo.mapper.js';
import type {
    DriverCargoOrderResponse,
    DriverCargoDepartmentResponse,
    DriverTransportCargoResponse,
} from '../types/responses/driverTransportCargo.response.types.js';
import { validateDriverRoute } from '../utils/driverRouteValidation.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { assertDepartmentAccess, hasModuleAccess } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { palletStatusCodes, palletStatusScope } from '../../pallets/constants/pallets.const.js';
import {
    driverTransportStatusCodes,
    driverTransportStatusScope,
    driverTransportTypes,
    driverTransportSources,
} from '../constants/drivers.const.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import { broadcastDriverTransportChange } from '../sockets/driversSockets.js';
import {
    toActiveDriverTransportResponse,
    toDriverTransportResponse,
} from '../mappers/driverTransport.mapper.js';
import {
    DriverTransportsRepository,
    type DriverTransportWithDetails,
} from '../repository/driverTransports.repository.js';
import type {
    AddManualDriverTransportRequest,
    GetDriverTransportsQuery,
    GetDriverTransportCargoQuery,
    PatchDriverTransportStatusRequest,
} from '../types/requests/driverTransports.request.types.js';
import type {
    ActiveDriverTransportResponse,
    DriverTransportLocationResponse,
    DriverTransportResponse,
    DriverTransportUserResponse,
} from '../types/responses/driverTransports.response.types.js';

const driverTransportsRepository = new DriverTransportsRepository();
const transportCreationService = new DriverTransportCreationService();
const transportCargoRepository = new DriverTransportCargoRepository();

export class DriverTransportsService {
    async getCargoOrders(user: AppUser): Promise<DriverCargoOrderResponse[]> {
        return (await transportCargoRepository.findSelectableOrders(this.getAccessibleDepartmentIds(user))).map(
            toDriverCargoOrderResponse,
        );
    }

    async getCargoDepartments(user: AppUser): Promise<DriverCargoDepartmentResponse[]> {
        return transportCargoRepository.findSelectableDepartments(this.getAccessibleDepartmentIds(user));
    }

    async getCargo(query: GetDriverTransportCargoQuery, user: AppUser): Promise<DriverTransportCargoResponse[]> {
        const departmentIds = this.getAccessibleDepartmentIds(user);
        if (query.type === driverTransportTypes.cut_parts && !await transportCargoRepository.activeLaserExists(query.laserId)) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Wybierz aktywny laser przypisany do oddziału produkcji.');
        }
        if (query.type === driverTransportTypes.finished_shortages && departmentIds && !departmentIds.includes(query.departmentId)) {
            throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do tego działu.');
        }
        return toDriverTransportCargoResponse(await transportCargoRepository.findSelectableCargo(query, departmentIds));
    }

    async getTransportLocations(): Promise<DriverTransportLocationResponse[]> {
        const { warehouses, productionSites } = await driverTransportsRepository.findTransportLocations();
        return [
            ...warehouses.map((location) => ({ ...location, kind: 'warehouse' as const })),
            ...productionSites.map((location) => ({ ...location, kind: 'production-site' as const })),
        ];
    }

    async getActiveTransports(): Promise<ActiveDriverTransportResponse[]> {
        return (await driverTransportsRepository.findActiveTransports()).map(toActiveDriverTransportResponse);
    }

    async getStatuses(): Promise<StatusResponse[]> {
        return (await driverTransportsRepository.findStatuses()).map(toStatusResponse);
    }

    async getDrivers(): Promise<DriverTransportUserResponse[]> {
        return driverTransportsRepository.findDrivers();
    }

    async getTransports(query: GetDriverTransportsQuery, user: AppUser): Promise<DriverTransportResponse[]> {
        return (await driverTransportsRepository.findTransports(query, user.id)).map(toDriverTransportResponse);
    }

    async getTransport(id: number): Promise<DriverTransportResponse> {
        return toDriverTransportResponse(await this.ensureTransportExists(id));
    }

    async addManualTransport(input: AddManualDriverTransportRequest, user: AppUser): Promise<DriverTransportResponse> {
        validateDriverRoute(input);
        const { department, warehouses, productionSites } = await driverTransportsRepository.findManualTransportReferences(input);
        if (input.departmentId !== null && !department) throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Dział nie istnieje.');
        if (department && !hasModuleAccess(user, { module: modules.drivers, level: accessLevels.manage })) {
            assertDepartmentAccess(user, { department: department.slug });
        }
        const warehouseIds = [input.pickupWarehouseId, input.deliveryWarehouseId].filter((id) => id !== null);
        const siteIds = [input.pickupProductionSiteId, input.deliveryProductionSiteId].filter((id) => id !== null);
        if (warehouseIds.some((id) => !warehouses.some((warehouse) => warehouse.id === id)) ||
            siteIds.some((id) => !productionSites.some((site) => site.id === id))) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Lokalizacja odbioru lub dostawy nie istnieje.');
        }
        if ((department && department.active !== 1) || warehouses.some((warehouse) => warehouse.active !== 1)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wybierz aktywny dział i aktywne lokalizacje.');
        }
        const { palletIds, orderItemIds, shortageIds, expectedCargo, ...data } = input;
        const transport = await driverTransportsRepository.withCreationTransaction((transaction) =>
            transportCreationService.createTransport(transaction, {
                ...data, source: driverTransportSources.manual, triggerId: null, createdById: user.id,
            }, { palletIds, orderItemIds, shortageIds }, user, expectedCargo));
        broadcastDriverTransportChange({
            eventName: driverTransportSocketEvents.created,
            transport,
            actor: toSocketActor(user),
        });
        return toDriverTransportResponse(transport);
    }

    async acceptTransport(id: number, user: AppUser): Promise<DriverTransportResponse> {
        this.ensureDriver(user);
        const { transport, changed } = await driverTransportsRepository.withTransportTransaction(id, async (transaction) => {
            const current = await this.ensureTransportExists(id, transaction);
            if (current.driverId === user.id && current.acceptedAt) return { transport: current, changed: false };
            if (current.driverId !== null) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Transport został już przyjęty przez innego kierowcę.');
            }
            if (current.workflowStatus.code !== driverTransportStatusCodes.pending) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Przyjąć można wyłącznie oczekujący transport.');
            }
            const status = await this.ensureStatusExists(transaction, driverTransportStatusScope, driverTransportStatusCodes.accepted);
            const transport = await driverTransportsRepository.updateTransport(transaction, id, {
                statusId: status.id,
                driverId: user.id,
                acceptedAt: new Date(),
            });
            return { transport, changed: true };
        });
        if (changed) {
            broadcastDriverTransportChange({
                eventName: driverTransportSocketEvents.accepted,
                transport,
                actor: toSocketActor(user),
            });
        }
        return toDriverTransportResponse(transport);
    }

    async pickupTransport(id: number, user: AppUser): Promise<DriverTransportResponse> {
        this.ensureDriver(user);
        const { transport, changed } = await driverTransportsRepository.withTransportTransaction(id, async (transaction) => {
            const current = await this.ensureTransportExists(id, transaction);
            this.ensureAssignedDriver(current, user);
            if (current.pickedUpAt !== null) return { transport: current, changed: false };
            if (current.workflowStatus.code !== driverTransportStatusCodes.accepted) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Najpierw przyjmij transport.');
            }
            this.ensureTransportContentsValid(current);
            await transportCreationService.ensureTransportCargoAvailable(transaction, current, true);
            const status = await this.ensureStatusExists(transaction, driverTransportStatusScope, driverTransportStatusCodes.pickedUp);
            const now = new Date();
            if (current.pallets.length > 0) {
                const expectedStatus = await this.ensureStatusExists(transaction, palletStatusScope, palletStatusCodes.waitingForDriverPickup);
                const nextStatus = await this.ensureStatusExists(transaction, palletStatusScope, palletStatusCodes.pickedUpByDriver);
                const changedPallets = await driverTransportsRepository.updateTransportPallets(transaction, id, expectedStatus.id, {
                    statusId: nextStatus.id,
                    pickedUpAt: now,
                    pickedUpById: user.id,
                });
                this.ensureAllPalletsUpdated(changedPallets, current.pallets.length);
            }
            const transport = await driverTransportsRepository.updateTransport(transaction, id, { statusId: status.id, pickedUpAt: now });
            return { transport, changed: true };
        });
        if (changed) {
            broadcastDriverTransportChange({
                eventName: driverTransportSocketEvents.pickedUp,
                transport,
                actor: toSocketActor(user),
            });
        }
        return toDriverTransportResponse(transport);
    }

    async deliverTransport(id: number, user: AppUser): Promise<DriverTransportResponse> {
        this.ensureDriver(user);
        const { transport, changed } = await driverTransportsRepository.withTransportTransaction(id, async (transaction) => {
            const current = await this.ensureTransportExists(id, transaction);
            this.ensureAssignedDriver(current, user);
            if (current.deliveredAt !== null) return { transport: current, changed: false };
            if (current.workflowStatus.code !== driverTransportStatusCodes.pickedUp) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Najpierw potwierdź odbiór transportu.');
            }
            this.ensureTransportContentsValid(current);
            const status = await this.ensureStatusExists(transaction, driverTransportStatusScope, driverTransportStatusCodes.delivered);
            const now = new Date();
            if (current.pallets.length > 0) {
                const expectedStatus = await this.ensureStatusExists(transaction, palletStatusScope, palletStatusCodes.pickedUpByDriver);
                const nextStatus = await this.ensureStatusExists(transaction, palletStatusScope, palletStatusCodes.deliveredByDriver);
                const changedPallets = await driverTransportsRepository.updateTransportPallets(transaction, id, expectedStatus.id, {
                    statusId: nextStatus.id,
                    deliveredAt: now,
                    deliveredById: user.id,
                });
                this.ensureAllPalletsUpdated(changedPallets, current.pallets.length);
            }
            const transport = await driverTransportsRepository.updateTransport(transaction, id, { statusId: status.id, deliveredAt: now });
            return { transport, changed: true };
        });
        if (changed) {
            broadcastDriverTransportChange({
                eventName: driverTransportSocketEvents.delivered,
                transport,
                actor: toSocketActor(user),
            });
        }
        return toDriverTransportResponse(transport);
    }

    async cancelTransport(id: number, user: AppUser): Promise<DriverTransportResponse> {
        const { transport, changed } = await driverTransportsRepository.withTransportTransaction(id, async (transaction) => {
            const current = await this.ensureTransportExists(id, transaction);
            if (current.source !== driverTransportSources.manual) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'W panelu użytkownika można anulować tylko transport ręczny.');
            }
            if (current.workflowStatus.code === driverTransportStatusCodes.cancelled) return { transport: current, changed: false };
            this.ensureTransportCanBeCancelled(current);
            const status = await this.ensureStatusExists(transaction, driverTransportStatusScope, driverTransportStatusCodes.cancelled);
            await transportCargoRepository.releaseCargo(transaction, id);
            const transport = await driverTransportsRepository.updateTransport(transaction, id, { statusId: status.id });
            return { transport, changed: true };
        });
        if (changed) {
            broadcastDriverTransportChange({
                eventName: driverTransportSocketEvents.cancelled,
                transport,
                actor: toSocketActor(user),
            });
        }
        return toDriverTransportResponse(transport);
    }

    async patchTransportStatus(id: number, input: PatchDriverTransportStatusRequest, user: AppUser): Promise<DriverTransportResponse> {
        const { transport, changed } = await driverTransportsRepository.withTransportTransaction(id, async (transaction) => {
            let current = await this.ensureTransportExists(id, transaction);
            const code = input.status;
            if (code === driverTransportStatusCodes.cancelled) {
                if (current.workflowStatus.code === code) return { transport: current, changed: false };
                this.ensureTransportCanBeCancelled(current);
                const status = await this.ensureStatusExists(transaction, driverTransportStatusScope, code);
                await transportCargoRepository.releaseCargo(transaction, id);
                const transport = await driverTransportsRepository.updateTransport(transaction, id, { statusId: status.id });
                return { transport, changed: true };
            }
            const driverId = code === driverTransportStatusCodes.pending ? null : input.driverId;
            if (current.workflowStatus.code === code && current.driverId === driverId) return { transport: current, changed: false };
            if (driverId !== null && !await driverTransportsRepository.findDriver(transaction, driverId)) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Wybrany użytkownik nie jest kierowcą.');
            }
            if (current.workflowStatus.code === driverTransportStatusCodes.cancelled) {
                await transportCreationService.restoreTransportCargo(transaction, current);
                current = await this.ensureTransportExists(id, transaction);
            }
            this.ensureTransportContentsValid(current);
            const status = await this.ensureStatusExists(transaction, driverTransportStatusScope, code);
            const now = new Date();
            const acceptedAt = driverId === null ? null : current.acceptedAt ?? now;
            const pickedUpAt = code === driverTransportStatusCodes.pickedUp || code === driverTransportStatusCodes.delivered
                ? current.pickedUpAt ?? now : null;
            const deliveredAt = code === driverTransportStatusCodes.delivered ? current.deliveredAt ?? now : null;
            if (pickedUpAt && !current.pickedUpAt) {
                await transportCreationService.ensureTransportCargoAvailable(transaction, current, true);
            }
            if (current.pallets.length > 0) {
                const expectedCode = current.deliveredAt ? palletStatusCodes.deliveredByDriver
                    : current.pickedUpAt ? palletStatusCodes.pickedUpByDriver : palletStatusCodes.waitingForDriverPickup;
                const nextCode = deliveredAt ? palletStatusCodes.deliveredByDriver
                    : pickedUpAt ? palletStatusCodes.pickedUpByDriver : palletStatusCodes.waitingForDriverPickup;
                const expectedStatus = await this.ensureStatusExists(transaction, palletStatusScope, expectedCode);
                const nextStatus = await this.ensureStatusExists(transaction, palletStatusScope, nextCode);
                const changedPallets = await driverTransportsRepository.updateTransportPallets(transaction, id, expectedStatus.id, {
                    statusId: nextStatus.id,
                    pickedUpAt, pickedUpById: pickedUpAt ? driverId : null,
                    deliveredAt, deliveredById: deliveredAt ? driverId : null,
                });
                this.ensureAllPalletsUpdated(changedPallets, current.pallets.length);
            }
            const transport = await driverTransportsRepository.updateTransport(transaction, id, {
                statusId: status.id, driverId, acceptedAt, pickedUpAt, deliveredAt,
            });
            return { transport, changed: true };
        });
        if (changed) {
            broadcastDriverTransportChange({
                eventName: driverTransportSocketEvents.statusChanged,
                transport,
                actor: toSocketActor(user),
            });
        }
        return toDriverTransportResponse(transport);
    }

    private getAccessibleDepartmentIds(user: AppUser): number[] | undefined {
        return hasModuleAccess(user, { module: modules.drivers, level: accessLevels.manage })
            ? undefined
            : user.access.departments.map((department) => department.departmentId);
    }

    private ensureTransportCanBeCancelled(transport: DriverTransportWithDetails): void {
        const code = transport.workflowStatus.code;
        if (transport.pickedUpAt !== null ||
            (code !== driverTransportStatusCodes.pending && code !== driverTransportStatusCodes.accepted)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Anulować można tylko transport oczekujący lub przyjęty, przed odbiorem.');
        }
    }

    private ensureDriver(user: AppUser): void {
        if (user.role?.slug !== 'driver') {
            throw new AppError(ErrorNames.FORBIDDEN, 403, 'Tę akcję może wykonać wyłącznie kierowca.');
        }
    }

    private ensureAssignedDriver(transport: DriverTransportWithDetails, user: AppUser): void {
        if (transport.driverId !== user.id) {
            throw new AppError(ErrorNames.FORBIDDEN, 403, 'Transport może obsługiwać tylko przypisany kierowca.');
        }
    }

    private ensureTransportContentsValid(transport: DriverTransportWithDetails): void {
        const pallets = transport.pallets.length;
        const items = transport.orderItems.length;
        const shortages = transport.shortages.length;
        const validByType = {
            custom: pallets === 0 && items === 0 && shortages === 0,
            container: pallets > 0 && items === 0 && shortages === 0,
            cut_parts: pallets === 0 && items + shortages > 0,
            finished_shortages: pallets === 0 && items === 0 && shortages > 0,
        };
        const valid = validByType[transport.type];
        const released = [...transport.pallets, ...transport.orderItems, ...transport.shortages].some((item) => item.releasedAt !== null);
        if (!valid || released) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Skład transportu jest nieprawidłowy lub jego rezerwacja została zwolniona.');
        }
    }

    private ensureAllPalletsUpdated(changedPallets: number, expectedCount: number): void {
        if (changedPallets !== expectedCount) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Statusy palet nie pozwalają potwierdzić całego transportu.');
        }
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
