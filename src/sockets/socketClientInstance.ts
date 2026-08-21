import type { SocketClient } from './SocketClient.js';

export let socketClient: SocketClient | null = null;

export function setSocketClient(client: SocketClient): void {
    socketClient = client;
}
