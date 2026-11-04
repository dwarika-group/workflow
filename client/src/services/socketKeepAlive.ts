import { apiInterceptor } from 'services/apiClient';
import { socket } from 'services/socketClient';

export const RECONNECT_DELAY_MAX_MS = 30_000;

export function keepSocketAlive(onReconnect: () => void): () => void {
    let stopped = false;
    let hasConnected = false;
    let reconnectDelay = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

    const reconnect = () => {
        if (stopped || socket.connected || socket.active || reconnectTimer !== undefined) return;
        reconnectTimer = setTimeout(() => {
            reconnectTimer = undefined;
            void apiInterceptor.acquireToken().then((ok) => {
                if (ok && !stopped && !socket.connected && !socket.active) socket.connect();
            });
        }, reconnectDelay);
        reconnectDelay = Math.min(Math.max(reconnectDelay * 2, 1000), RECONNECT_DELAY_MAX_MS);
    };

    const onConnect = () => {
        reconnectDelay = 0;
        if (hasConnected) onReconnect();
        hasConnected = true;
    };
    const onConnectError = (err: Error) => {
        if (socket.active) return;
        if (err.message.includes('Authentication')) apiInterceptor.triggerRefresh();
        reconnect();
    };
    const onDisconnect = (reason: string) => {
        if (reason === 'io server disconnect') reconnect();
    };

    socket.on('connect', onConnect);
    socket.on('connect_error', onConnectError);
    socket.on('disconnect', onDisconnect);
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', reconnect);
    socket.connect();

    return () => {
        stopped = true;
        clearTimeout(reconnectTimer);
        socket.off('connect', onConnect);
        socket.off('connect_error', onConnectError);
        socket.off('disconnect', onDisconnect);
        window.removeEventListener('online', reconnect);
        document.removeEventListener('visibilitychange', reconnect);
        socket.disconnect();
    };
}
