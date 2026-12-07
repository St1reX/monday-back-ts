import { MachineType } from '@prisma/client';

import { driverTransportSocketEvents } from '../sockets/driversSocketEvents.const.js';
import { driverTransportTypes, driverTransportSources } from '../constants/drivers.const.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { appLogger } from '../../../config/logger/appLogger.js';
import { DriverTransportCargoRepository } from '../repository/driverTransportCargo.repository.js';
import { DriverTriggersRepository } from '../repository/driverTriggers.repository.js';
import { getDriverTriggerSlot } from '../utils/driverTriggerSchedule.js';
import { matchesDriverPalletContractor } from '../utils/driverPalletContractor.js';
import {
    broadcastDriverTransportChange,
    broadcastDriverTriggersChanged,
} from '../sockets/driversSockets.js';
import { DriverTransportCreationService } from './driverTransportCreation.service.js';

const driverTriggersRepository = new DriverTriggersRepository();
const driverTransportCargoRepository = new DriverTransportCargoRepository();
const creationService = new DriverTransportCreationService();

export class DriverScheduledTransportsService {
    /**
     * Obsługuje bieżącą minutę harmonogramów w strefie Europe/Warsaw, bez nadrabiania pominiętych terminów.
     * Każdą regułę sprawdza ponownie w transakcji; tworzy transport dla dostępnego ładunku i zapisuje termin także przy jego braku.
     * Po zapisie wysyła sockety; błąd pojedynczej reguły loguje i przechodzi do następnej.
     */
    async run(startedAt: Date): Promise<void> {
        const triggers = await driverTriggersRepository.findScheduledTriggers();
        for (const candidate of triggers) {
            if (!getDriverTriggerSlot(candidate, new Date(), startedAt)) continue;
            try {
                const result = await driverTriggersRepository.withScheduledTriggerTransaction(
                    candidate.id,
                    async (transaction, trigger) => {
                        const slot = getDriverTriggerSlot(trigger, new Date(), startedAt);
                        if (!slot) return null;
                        if (
                            trigger.type === driverTransportTypes.custom ||
                            (trigger.department !== null && trigger.department.active !== 1) ||
                            trigger.contractor?.active === false ||
                            (trigger.pickupWarehouse !== null && trigger.pickupWarehouse.active !== 1) ||
                            (trigger.deliveryWarehouse !== null && trigger.deliveryWarehouse.active !== 1) ||
                            (trigger.type !== driverTransportTypes.cut_parts && trigger.departmentId === null) ||
                            (trigger.type === driverTransportTypes.cut_parts &&
                                (trigger.laser?.type !== MachineType.LASER || !trigger.laser.active ||
                                    trigger.laser.productionSiteId === null ||
                                    trigger.laser.productionSiteId !== trigger.pickupProductionSiteId))
                        ) {
                            throw new AppError(
                                ErrorNames.CONFLICT,
                                409,
                                'Harmonogram wymaga aktywnego działu, lasera i lokalizacji odbioru.',
                            );
                        }
                        const cargo =
                            trigger.type === driverTransportTypes.container
                                ? {
                                      palletIds: (
                                          await driverTransportCargoRepository.findPendingPallets(
                                              transaction,
                                              trigger.departmentId!,
                                          )
                                      )
                                          .filter((pallet) => matchesDriverPalletContractor(pallet, trigger))
                                          .map((pallet) => pallet.id),
                                      orderItemIds: [],
                                      shortageIds: [],
                                  }
                                : await driverTransportCargoRepository.findAvailableScheduledParts(
                                      transaction,
                                      trigger,
                                  );
                        const hasCargo =
                            cargo.palletIds.length + cargo.orderItemIds.length + cargo.shortageIds.length > 0;
                        const transport = hasCargo
                            ? await creationService.createTransport(
                                  transaction,
                                  {
                                      type: trigger.type,
                                      source: driverTransportSources.automatic,
                                      triggerId: trigger.id,
                                      departmentId: trigger.departmentId,
                                      createdById: null,
                                      pickupWarehouseId: trigger.pickupWarehouseId,
                                      pickupProductionSiteId: trigger.pickupProductionSiteId,
                                      deliveryWarehouseId: trigger.deliveryWarehouseId,
                                      deliveryProductionSiteId: trigger.deliveryProductionSiteId,
                                      notes: null,
                                      weightKg: null,
                                  },
                                  cargo,
                              )
                            : null;
                        await driverTriggersRepository.markScheduledSlot(
                            transaction,
                            trigger.id,
                            slot,
                            transport ? 1 : 0,
                        );
                        return { transport };
                    },
                );
                if (result) {
                    if (result.transport)
                        broadcastDriverTransportChange({
                            eventName: driverTransportSocketEvents.created,
                            transport: result.transport,
                            actor: null,
                        });
                    broadcastDriverTriggersChanged();
                    appLogger.info(
                        `[driver-transports] Trigger ${candidate.id}: ${result.transport ? 'transport created' : 'no available cargo'}.`,
                    );
                }
            } catch (error) {
                appLogger.error(
                    `[driver-transports] Trigger ${candidate.id} failed: ${error instanceof Error ? error.message : String(error)}`,
                );
            }
        }
    }
}
