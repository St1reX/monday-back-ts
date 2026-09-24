import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { ShippingLabelsController } from './controllers/shippingLabels.controller.js';

const canWriteShippingLabels = requireModule([
    { module: modules.warehouse, level: accessLevels.write },
]);

const shippingLabelsRouter = Router();
const shippingLabelsController = new ShippingLabelsController();

shippingLabelsRouter.post('/', canWriteShippingLabels, shippingLabelsController.createLabel);

export default shippingLabelsRouter;
