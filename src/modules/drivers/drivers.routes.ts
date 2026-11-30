import { Router } from 'express';
import driverTransportCargoRouter from './routes/driverTransportCargo.router.js';
import driverTriggersRouter from './routes/driverTriggers.router.js';
import driverTransportsRouter from './routes/driverTransports.router.js';

const driversRouter = Router();

driversRouter.use('/cargo', driverTransportCargoRouter);
driversRouter.use('/triggers', driverTriggersRouter);
driversRouter.use(driverTransportsRouter);

export default driversRouter;
