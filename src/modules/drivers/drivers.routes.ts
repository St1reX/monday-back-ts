import { mountRouter } from '../../shared/utils/application/loadRoutes.js';
import { Router } from 'express';
import driverTransportCargoRouter from './routes/driverTransportCargo.router.js';
import driverTriggersRouter from './routes/driverTriggers.router.js';
import driverTransportsRouter from './routes/driverTransports.router.js';

const driversRouter = Router();

mountRouter(driversRouter, '/cargo', driverTransportCargoRouter);
mountRouter(driversRouter, '/triggers', driverTriggersRouter);
driversRouter.use(driverTransportsRouter);

export default driversRouter;
