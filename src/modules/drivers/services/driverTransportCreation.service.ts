import type { DriverTransportSource, DriverTransportType, Prisma } from '@prisma/client';

import { AppError, ErrorNames } from '../../../errors/errors.js';
import { assertDepartmentAccess, hasModuleAccess } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import type { AppUser } from '../../../types/appUser.types.js';
import type { AddManualDriverTransportRequest } from '../types/requests/driverTransports.request.types.js';
import { getPalletTotalWeightKg } from '../../pallets/utils/palletWeight.js';
import {
    driverTransportStatusCodes,
    driverTransportStatusScope,
    driverTransportTypes,
    driverTransportSources,
} from '../constants/drivers.const.js';
import {
    DriverTransportCargoRepository,
    type DriverTransportCargoSelection,
} from '../repository/driverTransportCargo.repository.js';
import {
    DriverTransportsRepository,
    type DriverTransportWithDetails,
} from '../repository/driverTransports.repository.js';

type CargoIds = Pick<DriverTransportCargoSelection, 'palletIds' | 'orderItemIds' | 'shortageIds'>;
type TransportCreationData = {
    type: DriverTransportType;
    source: DriverTransportSource;
    departmentId: number | null;
    triggerId: number | null;
    createdById: number | null;
    pickupWarehouseId: number | null;
    pickupProductionSiteId: number | null;
    deliveryWarehouseId: number | null;
    deliveryProductionSiteId: number | null;
    notes: string | null;
    weightKg: number | null;
};

const cargoRepository = new DriverTransportCargoRepository();
const transportsRepository = new DriverTransportsRepository();

export class DriverTransportCreationService {
    /**
     * W transakcji przekazanej przez wywołującego tworzy oczekujący transport z rezerwacjami dostępnego ładunku.
     * Sprawdza zgodność składu z typem, opcjonalny dostęp użytkownika i oczekiwane ilości; dla palet oblicza łączną wagę.
     * Transport custom wymaga ręcznego źródła i opisu zamiast ładunku systemowego; metoda nie emituje socketów.
     */
    async createTransport(
        transaction: Prisma.TransactionClient,
        data: TransportCreationData,
        ids: CargoIds,
        user?: AppUser,
        expectedCargo?: AddManualDriverTransportRequest['expectedCargo'],
    ): Promise<DriverTransportWithDetails> {
        if (data.type === driverTransportTypes.custom && (data.source !== driverTransportSources.manual || !data.notes?.trim())) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Transport custom wymaga ręcznego zgłoszenia i opisu ładunku.',
            );
        }
        const cargo = await this.prepareCargo(transaction, data, ids, user);
        if (expectedCargo) {
            const quantities = new Map([
                ...cargo.pallets.map((item) => [`pallet:${item.palletId}`, 1] as const),
                ...cargo.orderItems.map((item) => [`order_item:${item.orderItemId}`, item.quantity] as const),
                ...cargo.shortages.map((item) => [`shortage:${item.shortageId}`, item.quantity] as const),
            ]);
            const expectedKeys = new Set(expectedCargo.map((item) => `${item.kind}:${item.id}`));
            if (
                expectedCargo.length !== quantities.size ||
                expectedKeys.size !== quantities.size ||
                expectedCargo.some((item) => quantities.get(`${item.kind}:${item.id}`) !== item.quantity)
            ) {
                throw new AppError(
                    ErrorNames.CONFLICT,
                    409,
                    'Ilości ładunku zmieniły się. Sprawdź aktualne podsumowanie i zapisz zlecenie ponownie.',
                );
            }
        }
        const status = await transportsRepository.findStatus(
            transaction,
            driverTransportStatusScope,
            driverTransportStatusCodes.pending,
        );
        if (!status) throw new AppError(ErrorNames.CONFLICT, 409, 'Brakuje aktywnego statusu pending dla transportów.');
        return transportsRepository.createTransport(transaction, {
            ...data,
            statusId: status.id,
            weightKg:
                data.type === driverTransportTypes.container
                    ? cargo.pallets.reduce((sum, pallet) => sum + pallet.weightKg, 0)
                    : data.weightKg,
            pallets: { create: cargo.pallets },
            orderItems: { create: cargo.orderItems },
            shortages: { create: cargo.shortages },
        });
    }

    /** Po ponownym sprawdzeniu dostępności i ilości przywraca rezerwacje ładunku w przekazanej transakcji. */
    async restoreTransportCargo(
        transaction: Prisma.TransactionClient,
        transport: DriverTransportWithDetails,
    ): Promise<void> {
        await this.ensureTransportCargoAvailable(transaction, transport);
        await cargoRepository.restoreCargo(transaction, transport.id);
    }

    /** Sprawdza skład, brak duplikatów, dostępność ładunku i opcjonalny dostęp do działów; przygotowuje ilości i wagi rezerwacji. */
    private async prepareCargo(
        transaction: Prisma.TransactionClient,
        data: Pick<TransportCreationData, 'type' | 'departmentId' | 'pickupProductionSiteId'>,
        ids: CargoIds,
        user?: AppUser,
        currentTransportId?: number,
    ) {
        const { palletIds, orderItemIds, shortageIds } = ids;
        const hasPallets = palletIds.length > 0;
        const hasItems = orderItemIds.length > 0;
        const hasShortages = shortageIds.length > 0;
        const validByType = {
            custom: !hasPallets && !hasItems && !hasShortages,
            container: hasPallets && !hasItems && !hasShortages,
            cut_parts: !hasPallets && (hasItems || hasShortages) && data.pickupProductionSiteId !== null,
            finished_shortages: !hasPallets && !hasItems && hasShortages && data.departmentId !== null,
        };
        const valid = validByType[data.type];
        if (!valid || [palletIds, orderItemIds, shortageIds].some((values) => new Set(values).size !== values.length)) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Skład nie pasuje do typu transportu lub zawiera powtórzone pozycje. Transport custom nie może zawierać ładunku systemowego.',
            );
        }
        if (data.type === driverTransportTypes.custom) return { pallets: [], orderItems: [], shortages: [] };

        const cargo = await cargoRepository.findAvailableCargo(
            transaction,
            { ...data, type: data.type, ...ids },
            currentTransportId,
        );
        if (
            cargo.pallets.length !== palletIds.length ||
            cargo.orderItems.length !== orderItemIds.length ||
            cargo.shortages.length !== shortageIds.length
        ) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Część ładunku nie jest gotowa, ma inny punkt odbioru lub została już przypisana do transportu.',
            );
        }
        if (user && !hasModuleAccess(user, { module: modules.drivers, level: accessLevels.manage })) {
            const departments = new Set([
                ...cargo.pallets.flatMap((pallet) => (pallet.ownerDepartment ? [pallet.ownerDepartment.slug] : [])),
                ...cargo.orderItems.map((item) => item.order.department.slug),
                ...cargo.shortages.map((shortage) => shortage.department.slug),
            ]);
            for (const department of departments) assertDepartmentAccess(user, { department });
        }
        return {
            pallets: cargo.pallets.map((pallet) => {
                const weightKg = getPalletTotalWeightKg(
                    pallet,
                    [...pallet.items, ...pallet.warehouseItems].reduce(
                        (sum, item) => sum + (item.product.weightKg ?? 0) * item.quantity,
                        0,
                    ),
                );
                if (!Number.isFinite(weightKg) || weightKg < 0) {
                    throw new AppError(ErrorNames.CONFLICT, 409, `Paleta ${pallet.id} ma nieprawidłową wagę.`);
                }
                return { palletId: pallet.id, weightKg };
            }),
            orderItems: cargo.orderItems.map((item) => ({ orderItemId: item.id, quantity: item.quantity })),
            shortages: cargo.shortages.map((shortage) => ({
                shortageId: shortage.id,
                quantity: shortage.quantity,
            })),
        };
    }

    /**
     * Sprawdza bieżącą dostępność ładunku i zgodność ilości pozycji oraz braków z zapisanym transportem.
     * ignoreCurrentReservation pozwala pominąć własną rezerwację transportu przy sprawdzaniu zajętości ładunku.
     */
    async ensureTransportCargoAvailable(
        transaction: Prisma.TransactionClient,
        transport: DriverTransportWithDetails,
        ignoreCurrentReservation = false,
    ): Promise<void> {
        const cargo = await this.prepareCargo(
            transaction,
            transport,
            {
                palletIds: transport.pallets.map((item) => item.palletId),
                orderItemIds: transport.orderItems.map((item) => item.orderItemId),
                shortageIds: transport.shortages.map((item) => item.shortageId),
            },
            undefined,
            ignoreCurrentReservation ? transport.id : undefined,
        );
        const orderQuantities = new Map(cargo.orderItems.map((item) => [item.orderItemId, item.quantity]));
        const shortageQuantities = new Map(cargo.shortages.map((item) => [item.shortageId, item.quantity]));
        if (
            transport.orderItems.some((item) => orderQuantities.get(item.orderItemId) !== item.quantity) ||
            transport.shortages.some((item) => shortageQuantities.get(item.shortageId) !== item.quantity)
        ) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Ilości ładunku zmieniły się. Utwórz nowe zlecenie transportu.',
            );
        }
    }
}
