import type { Prisma } from '@prisma/client';

import { driverTransportTypes, driverTransportSources } from '../constants/drivers.const.js';
import { DriverTriggersRepository } from '../repository/driverTriggers.repository.js';
import { matchesDriverPalletContractor } from '../utils/driverPalletContractor.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { DriverTransportSocketData } from '../repository/driverTransports.repository.js';
import { DriverTransportCreationService } from './driverTransportCreation.service.js';
import { getPalletTotalWeightKg } from '../../pallets/utils/palletWeight.js';
import {
    DriverTransportCargoRepository,
    type PendingDriverPallet,
} from '../repository/driverTransportCargo.repository.js';

type TransportGroupPallet = { id: number; weightKg: number; orderIds: number[] };
type ActiveTrigger = Awaited<ReturnType<DriverTriggersRepository['findActiveConfirmationTriggers']>>[number];

const driverTriggersRepository = new DriverTriggersRepository();
const driverTransportCargoRepository = new DriverTransportCargoRepository();
const transportCreationService = new DriverTransportCreationService();

export class DriverAutomationService {
    /**
     * Tworzy transporty palet w transakcji zatwierdzania palety lub zamówienia działowego, również przez cron.
     * Dobiera pierwszą pasującą regułę według priorytetu i dzieli palety według limitów liczby lub wagi.
     * flushOrderId pozwala wysłać także niepełną końcową grupę zawierającą paletę tego zamówienia.
     * Zwraca utworzone transporty; sockety po zatwierdzeniu transakcji wysyła kod wywołujący.
     */
    async createTransports(
        transaction: Prisma.TransactionClient,
        input: { departmentId: number; createdById: number | null; flushOrderId?: number },
    ): Promise<DriverTransportSocketData[]> {
        const triggers = await driverTriggersRepository.findActiveConfirmationTriggers(transaction, input.departmentId);
        if (triggers.length === 0) return [];

        const pallets = await driverTransportCargoRepository.findPendingPallets(transaction, input.departmentId);
        const groups = new Map<ActiveTrigger, TransportGroupPallet[]>();
        for (const pallet of pallets) {
            const trigger = triggers.find((candidate) => matchesDriverPalletContractor(pallet, candidate));
            if (!trigger) continue;
            const group = groups.get(trigger) ?? [];
            group.push({
                id: pallet.id,
                weightKg: this.getPalletWeightKg(pallet),
                orderIds: pallet.assignments.map((assignment) => assignment.order.id),
            });
            groups.set(trigger, group);
        }

        const flushOrderId = input.flushOrderId;
        const transports: Array<{ trigger: ActiveTrigger; pallets: TransportGroupPallet[] }> = [];
        for (const [trigger, triggerPallets] of groups) {
            let group: TransportGroupPallet[] = [];
            let weightKg = 0;
            for (const pallet of triggerPallets) {
                const nextWeightKg = weightKg + pallet.weightKg;
                // Tolerance prevents binary floating point rounding from splitting a load at its exact weight limit.
                const tolerance = Number.EPSILON * Math.max(1, nextWeightKg, trigger.maxWeightKg ?? 0) * 8;
                if (
                    group.length > 0 &&
                    ((trigger.maxPallets !== null && group.length + 1 > trigger.maxPallets) ||
                        (trigger.maxWeightKg !== null && nextWeightKg - trigger.maxWeightKg > tolerance))
                ) {
                    transports.push({ trigger, pallets: group });
                    group = [];
                    weightKg = 0;
                }
                group.push(pallet);
                weightKg += pallet.weightKg;
                if (
                    (trigger.maxPallets !== null && group.length >= trigger.maxPallets) ||
                    (trigger.maxWeightKg !== null && weightKg >= trigger.maxWeightKg - tolerance)
                ) {
                    transports.push({ trigger, pallets: group });
                    group = [];
                    weightKg = 0;
                }
            }
            if (
                group.length > 0 &&
                flushOrderId !== undefined &&
                group.some((pallet) => pallet.orderIds.includes(flushOrderId))
            ) {
                transports.push({ trigger, pallets: group });
            }
        }
        if (transports.length === 0) return [];

        const createdTransports: DriverTransportSocketData[] = [];
        for (const { trigger, pallets } of transports) {
            createdTransports.push(
                await transportCreationService.createTransport(
                    transaction,
                    {
                        type: driverTransportTypes.container,
                        source: driverTransportSources.automatic,
                        triggerId: trigger.id,
                        departmentId: trigger.departmentId,
                        createdById: input.createdById,
                        pickupWarehouseId: trigger.pickupWarehouseId,
                        pickupProductionSiteId: trigger.pickupProductionSiteId,
                        deliveryWarehouseId: trigger.deliveryWarehouseId,
                        deliveryProductionSiteId: trigger.deliveryProductionSiteId,
                        notes: null,
                        weightKg: null,
                    },
                    { palletIds: pallets.map((pallet) => pallet.id), orderItemIds: [], shortageIds: [] },
                ),
            );
        }
        return createdTransports;
    }

    private getPalletWeightKg(pallet: PendingDriverPallet): number {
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
        return weightKg;
    }
}
