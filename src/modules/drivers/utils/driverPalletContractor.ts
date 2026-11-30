import type { PendingDriverPallet } from '../repository/driverTransportCargo.repository.js';

export function matchesDriverPalletContractor(
    pallet: PendingDriverPallet,
    trigger: { contractorId: number | null; contractor: { name: string } | null },
): boolean {
    if (trigger.contractorId === null) return true;
    return pallet.assignments.every(({ order }) =>
        order.contractorId !== null
            ? order.contractorId === trigger.contractorId
            : order.company?.trim().toLocaleLowerCase('pl') === trigger.contractor?.name.trim().toLocaleLowerCase('pl'),
    );
}
