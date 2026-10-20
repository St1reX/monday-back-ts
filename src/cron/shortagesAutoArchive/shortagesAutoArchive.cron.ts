import { appLogger } from '../../config/logger/appLogger.js';
import { shortageStatusCodes } from '../../modules/shortages/constants/shortages.const.js';
import { ShortagesRepository } from '../../modules/shortages/repository/shortages.repository.js';
import { broadcastShortageArchived } from '../../modules/shortages/sockets/shortageSockets.js';
import { warehouseItemStatusCodes } from '../../modules/warehouse/constants/warehouse.const.js';
import { shortagesAutoArchiveConfig } from './shortagesAutoArchive.config.js';

const shortagesRepository = new ShortagesRepository();

function millisecondsUntilNextRun(hour: number): number {
    const nextRun = new Date();
    nextRun.setHours(hour, 0, 0, 0);
    if (nextRun <= new Date()) nextRun.setDate(nextRun.getDate() + 1);
    return nextRun.getTime() - Date.now();
}

async function runShortagesAutoArchive(): Promise<void> {
    const cutoff = new Date(
        Date.now() - shortagesAutoArchiveConfig.archiveAfterHours * 60 * 60 * 1000,
    );
    const [shortages, archivedStatus, warehouseReadyStatus] = await Promise.all([
        shortagesRepository.findDoneShortagesForAutoArchive(cutoff),
        shortagesRepository.findStatusByCode(shortageStatusCodes.archived),
        shortagesRepository.findWarehouseItemStatusByCode(
            warehouseItemStatusCodes.productionReady,
        ),
    ]);

    if (!archivedStatus) {
        throw new Error('Brakuje statusu ARCHIVED dla braków.');
    }

    let archivedCount = 0;
    for (const shortage of shortages) {
        try {
            const archivedShortage = await shortagesRepository.archiveShortage({
                shortage,
                archivedStatusId: archivedStatus.id,
                warehouseItemStatusId: warehouseReadyStatus?.id ?? null,
                finishedById: null,
            });
            broadcastShortageArchived(
                archivedShortage.department.slug,
                archivedShortage.id,
                null,
            );
            archivedCount += 1;
        } catch (error) {
            appLogger.error(
                `[shortages-auto-archive] Failed for shortage ${shortage.id}: ${error instanceof Error ? error.message : String(error)}`,
            );
        }
    }

    appLogger.info(
        `[shortages-auto-archive] Archived ${archivedCount} of ${shortages.length} eligible shortages.`,
    );
}

let timer: NodeJS.Timeout | null = null;
let isRunning = false;

async function runSafely(): Promise<void> {
    if (isRunning) {
        appLogger.warn('[shortages-auto-archive] Previous run is still in progress.');
        return;
    }

    isRunning = true;
    try {
        await runShortagesAutoArchive();
    } catch (error) {
        appLogger.error(
            `[shortages-auto-archive] Failed: ${error instanceof Error ? error.message : String(error)}`,
        );
    } finally {
        isRunning = false;
    }
}

function schedule(hour: number): void {
    const delay = millisecondsUntilNextRun(hour);
    timer = setTimeout(async () => {
        await runSafely();
        schedule(hour);
    }, delay);
    timer.unref();
    appLogger.info(
        `[shortages-auto-archive] Next run scheduled in ${Math.round(delay / 60000)} minutes.`,
    );
}

export function startShortagesAutoArchiveCron(): void {
    if (!shortagesAutoArchiveConfig.enabled) {
        appLogger.info('[shortages-auto-archive] Cron is disabled.');
        return;
    }

    void runSafely();
    schedule(shortagesAutoArchiveConfig.hour);
}

export function stopShortagesAutoArchiveCron(): void {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
}
