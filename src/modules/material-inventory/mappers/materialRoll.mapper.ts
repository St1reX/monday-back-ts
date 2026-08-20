import type { SheetRollWithLaser } from '../repository/materialInventory.repository.js';
import type { MaterialRollResponse } from '../types/materialInventory.response.types.js';

export function toMaterialRollResponse(row: SheetRollWithLaser): MaterialRollResponse {
    return {
        id: row.id,
        number: row.number,
        receivedDate: row.receivedDate.toISOString(),
        weight: row.weight,
        width: row.width,
        thickness: row.thickness,
        grade: row.grade,
        hardness: row.hardness,
        installDate: row.installDate,
        machine: row.machine,
        installedAt: row.installedAt?.toISOString() || null,
        partialInstall: row.partialInstall,
        originalWeightBeforePartial: row.originalWeightBeforePartial,
        laserId: row.laserId,
        laserName: row.laser.name,
    };
}
