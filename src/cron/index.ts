import {
    startDepartmentOrdersCompletionCron,
    stopDepartmentOrdersCompletionCron,
} from './departmentOrdersCompletion/departmentOrdersCompletion.cron.js';
import {
    startExternalProductsSyncCron,
    stopExternalProductsSyncCron,
} from './externalProductsSync/externalProductsSync.cron.js';
import {
    startShortagesAutoArchiveCron,
    stopShortagesAutoArchiveCron,
} from './shortagesAutoArchive/shortagesAutoArchive.cron.js';
import {
    startDataDumpCron,
    stopDataDumpCron,
} from './dataDump/dataDump.cron.js';

import { startDailyMemeCron, stopDailyMemeCron } from './dailyMeme/dailyMeme.cron.js';

const cronJobs = [
    { start: startDailyMemeCron, stop: stopDailyMemeCron },
    {
        start: startExternalProductsSyncCron,
        stop: stopExternalProductsSyncCron,
    },
    {
        start: startDepartmentOrdersCompletionCron,
        stop: stopDepartmentOrdersCompletionCron,
    },
    {
        start: startShortagesAutoArchiveCron,
        stop: stopShortagesAutoArchiveCron,
    },
    {
        start: startDataDumpCron,
        stop: stopDataDumpCron,
    },
];

export function startCrons(): void {
    cronJobs.forEach((cron) => cron.start());
}

export function stopCrons(): void {
    cronJobs.forEach((cron) => cron.stop());
}
