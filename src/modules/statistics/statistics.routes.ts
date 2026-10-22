import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { StatisticsController } from './statistics.controller.js';

const canReadStatistics = requireModule([
    { module: modules.administration, level: accessLevels.manage },
]);

const statisticsRouter = Router();
const statisticsController = new StatisticsController();

statisticsRouter.get(
    '/history',
    canReadStatistics,
    statisticsController.getHistoricalStatistics,
);
statisticsRouter.get(
    '/current-production',
    canReadStatistics,
    statisticsController.getCurrentProductionStatistics,
);
statisticsRouter.get(
    '/daily-performance',
    canReadStatistics,
    statisticsController.getDailyPerformanceStatistics,
);

export default statisticsRouter;
