import type { SheetRollWithMachines } from '../repository/materialInventory.repository.js';
import moment from '../../../shared/utils/date/formatDate.js';
import type { MaterialRollResponse } from '../types/responses/materialInventory.response.types.js';

export function toMaterialRollResponse(
    row: SheetRollWithMachines,
): MaterialRollResponse {
    return {
        id: row.id,
        number: row.number,
        receivedDate: moment(row.receivedDate).toISOString(),
        weight: row.weight,
        width: row.width,
        thickness: row.thickness,
        grade: row.grade,
        hardness: row.hardness,
        installDate: row.installDate,
        installedMachineId: row.installedMachineId,
        installedMachineName: row.installedMachine?.name ?? null,
        installedAt: row.installedAt
            ? moment(row.installedAt).toISOString()
            : null,
        partialInstall: row.partialInstall,
        originalWeightBeforePartial: row.originalWeightBeforePartial,
        documentPath: row.documentPath,
        documentOriginalName: row.documentOriginalName,
        archivedAt: row.archivedAt
            ? moment(row.archivedAt).toISOString()
            : null,
        assignedMachineId: row.assignedMachineId,
        assignedMachineName: row.assignedMachine.name,
        assignedMachineColor: row.assignedMachine.color,
    };
}
