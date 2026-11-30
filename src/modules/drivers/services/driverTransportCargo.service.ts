import { AppError, ErrorNames } from '../../../errors/errors.js';
import { hasModuleAccess } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { DriverTransportCargoRepository } from '../repository/driverTransportCargo.repository.js';
import {
    toDriverCargoLaserResponse,
    toDriverCargoOrderResponse,
    toDriverTransportCargoResponse,
} from '../mappers/driverTransportCargo.mapper.js';
import type { GetDriverTransportCargoQuery } from '../types/requests/driverTransports.request.types.js';
import type {
    DriverCargoOrderResponse,
    DriverCargoLaserResponse,
    DriverCargoDepartmentResponse,
    DriverTransportCargoResponse,
} from '../types/responses/driverTransportCargo.response.types.js';

const repository = new DriverTransportCargoRepository();

export class DriverTransportCargoService {
    async getOrders(user: AppUser): Promise<DriverCargoOrderResponse[]> {
        return (await repository.findSelectableOrders(this.accessibleDepartmentIds(user))).map(
            toDriverCargoOrderResponse,
        );
    }

    async getLasers(): Promise<DriverCargoLaserResponse[]> {
        return (await repository.findSelectableLasers()).map(toDriverCargoLaserResponse);
    }

    async getDepartments(user: AppUser): Promise<DriverCargoDepartmentResponse[]> {
        return repository.findSelectableDepartments(this.accessibleDepartmentIds(user));
    }

    async getCargo(query: GetDriverTransportCargoQuery, user: AppUser): Promise<DriverTransportCargoResponse[]> {
        const departmentIds = this.accessibleDepartmentIds(user);
        if (query.type === 'finished_shortages' && departmentIds && !departmentIds.includes(query.departmentId)) {
            throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do tego działu.');
        }
        return toDriverTransportCargoResponse(await repository.findSelectableCargo(query, departmentIds));
    }

    private accessibleDepartmentIds(user: AppUser): number[] | undefined {
        return hasModuleAccess(user, { module: modules.drivers, level: accessLevels.manage })
            ? undefined
            : user.access.departments.map((department) => department.departmentId);
    }
}
