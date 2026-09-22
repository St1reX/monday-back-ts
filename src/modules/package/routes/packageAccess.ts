import { requireModule } from '../../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';

export const canReadPackages = requireModule([
    { module: modules.warehouse, level: accessLevels.read },
]);

export const canWritePackages = requireModule([
    { module: modules.warehouse, level: accessLevels.write },
]);
