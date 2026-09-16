import { env } from '../../../config/env.js';
import { requireModuleOrEnvApiKey } from '../../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';

const warehouseApiKeys = [env.MAGAZYN_API_KEY].filter((key): key is string => Boolean(key));

export const canReadWarehouse = requireModuleOrEnvApiKey([
    { module: modules.warehouse, level: accessLevels.read },
], warehouseApiKeys);

export const canWriteWarehouse = requireModuleOrEnvApiKey([
    { module: modules.warehouse, level: accessLevels.write },
], warehouseApiKeys);

export const canManageWarehouse = requireModuleOrEnvApiKey([
    { module: modules.warehouse, level: accessLevels.manage },
], warehouseApiKeys);
