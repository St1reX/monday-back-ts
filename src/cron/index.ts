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

const cronJobs = [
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
];

export function startCrons(): void {
    cronJobs.forEach((cron) => cron.start());
}

export function stopCrons(): void {
    cronJobs.forEach((cron) => cron.stop());
}
