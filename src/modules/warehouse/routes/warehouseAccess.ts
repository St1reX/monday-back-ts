import { requireModule } from '../../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';

export const canReadWarehouse = requireModule([
    { module: modules.warehouse, level: accessLevels.read },
]);

export const canWriteWarehouse = requireModule([
    { module: modules.warehouse, level: accessLevels.write },
]);

export const canManageWarehouse = requireModule([
    { module: modules.warehouse, level: accessLevels.manage },
]);
