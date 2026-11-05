import { appLogger } from '../../config/logger/appLogger.js';
import { DailyMemesService } from '../../modules/daily-memes/dailyMemes.service.js';

const dailyMemesService = new DailyMemesService();
const broadcastHour = 20;
const broadcastMinute = 10;
const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
let timer: NodeJS.Timeout | null = null;
let stopped = true;

function getWarsawDate(date: Date) {
    const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
    return {
        year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
        hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second),
    };
}

function getNextRun(): Date {
    const now = new Date();
    const local = getWarsawDate(now);
    const target = Date.UTC(local.year, local.month - 1, local.day, broadcastHour, broadcastMinute);
    const toUtc = (localTimestamp: number): number => {
        const parts = getWarsawDate(new Date(localTimestamp));
        const offset = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - localTimestamp;
        return localTimestamp - offset;
    };
    const today = toUtc(target);
    return new Date(today > now.getTime() ? today : toUtc(target + 24 * 60 * 60 * 1000));
}

function schedule(): void {
    if (stopped) return;
    const nextRun = getNextRun();
    timer = setTimeout(async () => {
        const local = getWarsawDate(new Date());
        try {
            // Skip a stale timer after a suspended process; do not send a late meme.
            if (local.hour === broadcastHour && local.minute === broadcastMinute) {
                const date = `${local.year}-${String(local.month).padStart(2, '0')}-${String(local.day).padStart(2, '0')}`;
                await dailyMemesService.broadcastDailyMeme(date);
            }
        } catch (error) {
            appLogger.error('[daily-memes] Broadcast failed', { message: error instanceof Error ? error.message : String(error) });
        } finally {
            schedule();
        }
    }, nextRun.getTime() - Date.now());
    timer.unref();
    appLogger.info(`[daily-memes] Next broadcast: ${nextRun.toISOString()} (20:10 Europe/Warsaw).`);
}

export function startDailyMemeCron(): void {
    if (!stopped) return;
    stopped = false;
    schedule();
}

export function stopDailyMemeCron(): void {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = null;
}
