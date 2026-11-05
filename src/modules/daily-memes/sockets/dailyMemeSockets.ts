import { socketClient } from '../../../sockets/socketClientInstance.js';
import type { DailyMemeEvent } from '../types/dailyMemes.response.types.js';

export function broadcastDailyMeme(event: DailyMemeEvent): void {
    socketClient?.getServer().volatile.emit('daily_meme', event);
}
