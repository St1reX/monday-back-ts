import { Router } from 'express';
import { requireModule } from '../../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import { DriverTransportCargoController } from '../controllers/driverTransportCargo.controller.js';

const canWriteDrivers = requireModule([{ module: modules.drivers, level: accessLevels.write }]);

const driverTransportCargoRouter = Router();
const driverTransportCargoController = new DriverTransportCargoController();

driverTransportCargoRouter.get('/orders', canWriteDrivers, driverTransportCargoController.getOrders);
driverTransportCargoRouter.get('/lasers', canWriteDrivers, driverTransportCargoController.getLasers);
driverTransportCargoRouter.get('/departments', canWriteDrivers, driverTransportCargoController.getDepartments);
driverTransportCargoRouter.get('/', canWriteDrivers, driverTransportCargoController.getCargo);

export default driverTransportCargoRouter;
