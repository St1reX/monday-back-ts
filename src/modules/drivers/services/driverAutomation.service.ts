import type { Prisma } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { DriverTransportSocketData } from '../repository/driverTransports.repository.js';
import { getPalletConstructionWeight } from '../../pallets/constants/pallets.const.js';
import {
    DriverAutomationRepository,
    type AutomaticTransportPallet,
    type PendingDriverPallet,
} from '../repository/driverAutomation.repository.js';

type TransportGroupPallet = AutomaticTransportPallet & { orderIds: number[] };
type ActiveTrigger = Awaited<ReturnType<DriverAutomationRepository['findActiveTriggers']>>[number];

const driverAutomationRepository = new DriverAutomationRepository();

export class DriverAutomationService {
    // Called only inside a department confirmation transaction, never by warehouse operations.
    async createTransports(
        transaction: Prisma.TransactionClient,
        input: { departmentId: number; createdById: number | null; flushOrderId?: number },
    ): Promise<DriverTransportSocketData[]> {
        const triggers = await driverAutomationRepository.findActiveTriggers(transaction, input.departmentId);
        if (triggers.length === 0) return [];

        const pallets = await driverAutomationRepository.findPendingPallets(transaction, input.departmentId);
        const groups = new Map<ActiveTrigger, TransportGroupPallet[]>();
        for (const pallet of pallets) {
            const trigger = triggers.find((candidate) => this.matchesContractor(pallet, candidate));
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
                if (group.length > 0 && (
                    (trigger.maxPallets !== null && group.length + 1 > trigger.maxPallets) ||
                    (trigger.maxWeightKg !== null && nextWeightKg - trigger.maxWeightKg > tolerance)
                )) {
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
            if (group.length > 0 && flushOrderId !== undefined && group.some((pallet) => pallet.orderIds.includes(flushOrderId))) {
                transports.push({ trigger, pallets: group });
            }
        }
        if (transports.length === 0) return [];

        const status = await driverAutomationRepository.findPendingTransportStatus(transaction);
        if (!status) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Brakuje aktywnego statusu pending dla transportów kierowców.');
        }
        const createdTransports: DriverTransportSocketData[] = [];
        for (const transport of transports) {
            createdTransports.push(await driverAutomationRepository.createTransport(transaction, {
                ...transport, statusId: status.id, createdById: input.createdById,
            }));
        }
        return createdTransports;
    }

    private matchesContractor(pallet: PendingDriverPallet, trigger: ActiveTrigger): boolean {
        if (trigger.contractorId === null) return true;
        return pallet.assignments.every(({ order }) => order.contractorId !== null
            ? order.contractorId === trigger.contractorId
            : order.company?.trim().toLocaleLowerCase('pl') === trigger.contractor?.name.trim().toLocaleLowerCase('pl'));
    }

    private getPalletWeightKg(pallet: PendingDriverPallet): number {
        const weightKg = pallet.manualWeightKg ?? (
            [...pallet.items, ...pallet.warehouseItems].reduce((sum, item) => sum + (item.product.weightKg ?? 0) * item.quantity, 0)
            + getPalletConstructionWeight(pallet.type) + (pallet.extraWeight ?? 0)
        );
        if (!Number.isFinite(weightKg) || weightKg < 0) {
            throw new AppError(ErrorNames.CONFLICT, 409, `Paleta ${pallet.id} ma nieprawidłową wagę.`);
        }
        return weightKg;
    }
}
