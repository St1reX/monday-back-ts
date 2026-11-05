import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { DailyMemesController } from './dailyMemes.controller.js';
import { uploadDailyMeme } from './uploads/dailyMemes.upload.js';

const isAdmin = requireModule([{ module: modules.administration, level: accessLevels.manage }]);
const dailyMemesRouter = Router();
const dailyMemesController = new DailyMemesController();

dailyMemesRouter.post('/', isAdmin, uploadDailyMeme, dailyMemesController.upload);

export default dailyMemesRouter;
