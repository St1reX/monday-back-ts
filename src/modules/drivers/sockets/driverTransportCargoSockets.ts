import { socketClient } from '../../../sockets/socketClientInstance.js';
import { driversSocketPage } from './driverSocketPages.js';

export function broadcastDriverTransportCargoChanged(): void {
    socketClient?.broadcastToPage(driversSocketPage, 'drivers:cargo_changed');
}
