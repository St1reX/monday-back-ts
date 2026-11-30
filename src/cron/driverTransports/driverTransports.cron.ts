import { appLogger } from '../../config/logger/appLogger.js';
import { DriverScheduledTransportsService } from '../../modules/drivers/services/driverScheduledTransports.service.js';

const service = new DriverScheduledTransportsService();
let timer: NodeJS.Timeout | null = null;
let startedAt: Date | null = null;
let running = false;

function schedule(): void {
    if (!startedAt) return;
    timer = setTimeout(
        async () => {
            timer = null;
            if (startedAt && !running) {
                running = true;
                try {
                    await service.run(startedAt);
                } catch (error) {
                    appLogger.error(
                        `[driver-transports] Scheduler failed: ${error instanceof Error ? error.message : String(error)}`,
                    );
                } finally {
                    running = false;
                }
            }
            schedule();
        },
        60_000 - (Date.now() % 60_000),
    );
    timer.unref();
}

export function startDriverTransportsCron(): void {
    if (startedAt) return;
    startedAt = new Date();
    schedule();
}

export function stopDriverTransportsCron(): void {
    startedAt = null;
    if (timer) clearTimeout(timer);
    timer = null;
}
