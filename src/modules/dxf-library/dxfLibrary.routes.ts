import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { DxfLibraryController } from './dxfLibrary.controller.js';

const canReadProducts = requireModule([{ module: modules.products, level: accessLevels.read }]);

const dxfLibraryRouter = Router();
const dxfLibraryController = new DxfLibraryController();

dxfLibraryRouter.get('/', canReadProducts, dxfLibraryController.getLibrary);
dxfLibraryRouter.get('/file', canReadProducts, dxfLibraryController.downloadFile);

export default dxfLibraryRouter;
