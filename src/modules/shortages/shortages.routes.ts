import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { ShortagesController } from './shortages.controller.js';
import { shortageImageUpload } from './uploads/shortages.upload.js';

const canReadShortages = requireModule([
    { module: modules.shortages, level: accessLevels.read },
]);
const canWriteShortages = requireModule([
    { module: modules.shortages, level: accessLevels.write },
]);

const shortagesRouter = Router();
const shortagesController = new ShortagesController();

shortagesRouter.get('/', canReadShortages, shortagesController.getShortages);
shortagesRouter.get('/statuses', canReadShortages, shortagesController.getStatuses);
shortagesRouter.post('/', canWriteShortages, shortagesController.createShortage);
shortagesRouter.patch('/:id/status', canWriteShortages, shortagesController.patchShortageStatus);
shortagesRouter.post('/:id/archive', canWriteShortages, shortagesController.archiveShortage);
shortagesRouter.post('/:id/image', canWriteShortages, shortageImageUpload.single('image'), shortagesController.uploadShortageImage);
shortagesRouter.patch('/:id', canWriteShortages, shortagesController.patchShortage);

export default shortagesRouter;
