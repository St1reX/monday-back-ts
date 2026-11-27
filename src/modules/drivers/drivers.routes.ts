import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { DriverTriggersController } from './controllers/driverTriggers.controller.js';
import { DriverTransportsController } from './controllers/driverTransports.controller.js';
import { DriverTransportCargoController } from './controllers/driverTransportCargo.controller.js';

const canReadDrivers = requireModule([{ module: modules.drivers, level: accessLevels.read }]);
const canWriteDrivers = requireModule([{ module: modules.drivers, level: accessLevels.write }]);
const canManageDrivers = requireModule([
    { module: modules.drivers, level: accessLevels.manage },
]);

const driversRouter = Router();
const driverTriggersController = new DriverTriggersController();
const driverTransportsController = new DriverTransportsController();
const driverTransportCargoController = new DriverTransportCargoController();

driversRouter.get('/cargo/orders', canWriteDrivers, driverTransportCargoController.getOrders);
driversRouter.get('/cargo/lasers', canWriteDrivers, driverTransportCargoController.getLasers);
driversRouter.get('/cargo/departments', canWriteDrivers, driverTransportCargoController.getDepartments);
driversRouter.get('/cargo', canWriteDrivers, driverTransportCargoController.getCargo);

// Triggers configure department automation; drivers:write cannot access them.
driversRouter.get('/triggers', canManageDrivers, driverTriggersController.getTriggers);
driversRouter.get('/triggers/:id', canManageDrivers, driverTriggersController.getTrigger);
driversRouter.post('/triggers', canManageDrivers, driverTriggersController.addTrigger);
driversRouter.patch('/triggers/:id', canManageDrivers, driverTriggersController.patchTrigger);
driversRouter.delete('/triggers/:id', canManageDrivers, driverTriggersController.deleteTrigger);

driversRouter.get('/transports', canReadDrivers, driverTransportsController.getTransports);
driversRouter.get('/transports/active', canReadDrivers, driverTransportsController.getActiveTransports);
driversRouter.get('/locations', canReadDrivers, driverTransportsController.getTransportLocations);
driversRouter.get('/statuses', canReadDrivers, driverTransportsController.getStatuses);
driversRouter.get('/users', canReadDrivers, driverTransportsController.getDrivers);
driversRouter.get('/transports/:id', canReadDrivers, driverTransportsController.getTransport);
driversRouter.post('/transports', canWriteDrivers, driverTransportsController.addManualTransport);
driversRouter.post('/transports/:id/accept', canWriteDrivers, driverTransportsController.acceptTransport);
driversRouter.post('/transports/:id/pickup', canWriteDrivers, driverTransportsController.pickupTransport);
driversRouter.post('/transports/:id/deliver', canWriteDrivers, driverTransportsController.deliverTransport);
driversRouter.post('/transports/:id/cancel', canWriteDrivers, driverTransportsController.cancelTransport);
driversRouter.patch('/transports/:id/status', canManageDrivers, driverTransportsController.patchTransportStatus);

export default driversRouter;
