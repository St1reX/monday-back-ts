import { Router } from 'express';
import { requireModule } from '../../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import { DriverTransportsController } from '../controllers/driverTransports.controller.js';

const canReadDrivers = requireModule([{ module: modules.drivers, level: accessLevels.read }]);
const canWriteDrivers = requireModule([{ module: modules.drivers, level: accessLevels.write }]);
const canManageDrivers = requireModule([{ module: modules.drivers, level: accessLevels.manage }]);

const driverTransportsRouter = Router();
const driverTransportsController = new DriverTransportsController();

driverTransportsRouter.get('/transports', canReadDrivers, driverTransportsController.getTransports);
driverTransportsRouter.get('/transports/active', canReadDrivers, driverTransportsController.getActiveTransports);
driverTransportsRouter.get('/locations', canReadDrivers, driverTransportsController.getTransportLocations);
driverTransportsRouter.get('/statuses', canReadDrivers, driverTransportsController.getStatuses);
driverTransportsRouter.get('/users', canReadDrivers, driverTransportsController.getDrivers);
driverTransportsRouter.get('/transports/:id', canReadDrivers, driverTransportsController.getTransport);
driverTransportsRouter.post('/transports', canWriteDrivers, driverTransportsController.addManualTransport);
driverTransportsRouter.post('/transports/:id/accept', canWriteDrivers, driverTransportsController.acceptTransport);
driverTransportsRouter.post('/transports/:id/pickup', canWriteDrivers, driverTransportsController.pickupTransport);
driverTransportsRouter.post('/transports/:id/deliver', canWriteDrivers, driverTransportsController.deliverTransport);
driverTransportsRouter.post('/transports/:id/cancel', canWriteDrivers, driverTransportsController.cancelTransport);
driverTransportsRouter.patch('/transports/:id/status', canManageDrivers, driverTransportsController.patchTransportStatus);

export default driverTransportsRouter;
