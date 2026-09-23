import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { PrintClientsController } from './controllers/printClients.controller.js';
import { PrintJobsController } from './controllers/printJobs.controller.js';
import { requirePrintClientApiKey } from './middleware/printClientAuth.middleware.js';
import { printJobFileUpload } from './uploads/printJobs.upload.js';

const canReadPrintJobs = requireModule([
    { module: modules.printJobs, level: accessLevels.read },
]);
const canWritePrintJobs = requireModule([
    { module: modules.printJobs, level: accessLevels.write },
]);
const canManagePrintJobs = requireModule([
    { module: modules.printJobs, level: accessLevels.manage },
]);

const printJobsRouter = Router();
const printJobsController = new PrintJobsController();
const printClientsController = new PrintClientsController();

printJobsRouter.get('/production-sites', canReadPrintJobs, printJobsController.listProductionSites);
printJobsRouter.get('/warehouses', canReadPrintJobs, printJobsController.listWarehouses);
printJobsRouter.get('/statuses', canReadPrintJobs, printJobsController.listStatuses);

printJobsRouter.get('/clients', canReadPrintJobs, printClientsController.listClients);
printJobsRouter.post('/clients', canManagePrintJobs, printClientsController.createClient);
printJobsRouter.get('/clients/:clientId', canReadPrintJobs, printClientsController.getClient);
printJobsRouter.delete('/clients/:clientId', canManagePrintJobs, printClientsController.deleteClient);
printJobsRouter.get('/clients/:clientId/jobs', canReadPrintJobs, printClientsController.listClientJobs);

printJobsRouter.get('/jobs', canReadPrintJobs, printJobsController.listJobs);
printJobsRouter.post('/jobs', canWritePrintJobs, printJobFileUpload.single('file'), printJobsController.createJob);
printJobsRouter.patch('/jobs/:jobId/status', canWritePrintJobs, printJobsController.patchJobStatus);

printJobsRouter.get('/claim', requirePrintClientApiKey, printJobsController.claimJobs);
printJobsRouter.post('/jobs/:jobId/complete', requirePrintClientApiKey, printJobsController.completeJob);
printJobsRouter.post('/jobs/:jobId/failed', requirePrintClientApiKey, printJobsController.failJob);

export default printJobsRouter;
