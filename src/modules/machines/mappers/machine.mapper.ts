import type { MachineWithProductionSite } from '../repository/machines.repository.js';
import { toLocationResponse } from '../../locations/mappers/location.mapper.js';
import moment from '../../../shared/utils/date/formatDate.js';
import type { MachineResponse } from '../types/responses/machines.response.types.js';

export function toMachineResponse(machine: MachineWithProductionSite): MachineResponse {
    return {
        id: machine.id,
        type: machine.type,
        name: machine.name,
        productionSiteId: machine.productionSiteId,
        productionSite: machine.productionSite ? toLocationResponse(machine.productionSite) : null,
        description: machine.description,
        color: machine.color,
        active: machine.active,
        sortOrder: machine.sortOrder,
        createdAt: moment(machine.createdAt).toISOString(),
        updatedAt: moment(machine.updatedAt).toISOString(),
    };
}
