import { Router } from 'express';
import { env } from '../../config/env.js';
import { requireModuleOrEnvApiKey } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { ShortagesController } from './shortages.controller.js';
import { shortageImageUpload } from './uploads/shortages.upload.js';

const brakiApiKeys = [env.BRAKI_API_KEY].filter((key): key is string => Boolean(key));
const canReadShortages = requireModuleOrEnvApiKey([
    { module: modules.shortages, level: accessLevels.read },
], brakiApiKeys);
const canWriteShortages = requireModuleOrEnvApiKey([
    { module: modules.shortages, level: accessLevels.write },
], brakiApiKeys);

const shortagesRouter = Router();
const shortagesController = new ShortagesController();

shortagesRouter.get('/', canReadShortages, shortagesController.getShortages);
shortagesRouter.get('/statuses', canReadShortages, shortagesController.getStatuses);
shortagesRouter.get('/:id', canReadShortages, shortagesController.getShortage);
shortagesRouter.post('/', canWriteShortages, shortagesController.createShortage);
shortagesRouter.patch('/:id/status', canWriteShortages, shortagesController.patchShortageStatus);
shortagesRouter.patch('/:id/department', canWriteShortages, shortagesController.moveShortageDepartment);
shortagesRouter.post('/:id/archive', canWriteShortages, shortagesController.archiveShortage);
shortagesRouter.post('/:id/image', canWriteShortages, shortageImageUpload.single('image'), shortagesController.uploadShortageImage);
shortagesRouter.patch('/:id', canWriteShortages, shortagesController.patchShortage);

export default shortagesRouter;
