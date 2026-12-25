import { useCallback, useEffect, useState } from 'react';
import socket from 'services/socketClient';
import { appendDeviceLogLines, DEVICE_LOGS_WATCH_TIMEOUT_MS } from './deviceLogs';

interface DeviceLogsState {
    lines: string[] | null;
    failed: boolean;
    resetFailure: () => void;
}

export function useDeviceLogs(deviceId: string | null, active: boolean, connected: boolean): DeviceLogsState {
    const [received, setReceived] = useState<{ deviceId: string; lines: string[] } | null>(null);
    const [failedId, setFailedId] = useState<string | null>(null);
    const [seenConnected, setSeenConnected] = useState(connected);
    if (connected !== seenConnected) {
        setSeenConnected(connected);
        if (connected) setFailedId(null);
    }
    const failed = deviceId !== null && failedId === deviceId;
    const watching = deviceId !== null && active && !failed;

    useEffect(() => {
        if (!watching || !deviceId) return;
        let live = true;
        const fail = () => {
            if (!live) return;
            live = false;
            setFailedId(deviceId);
        };
        const watch = () => {
            socket
                .timeout(DEVICE_LOGS_WATCH_TIMEOUT_MS)
                .emitWithAck('attendance:device:logs:watch', { id: deviceId })
                .then((ok) => {
                    if (!ok) fail();
                    else setReceived((prev) => (prev?.deviceId === deviceId ? prev : { deviceId, lines: [] }));
                })
                .catch(fail);
        };
        const onLines = ({ id, lines }: { id: string; lines: string[] }) => {
            if (!live || id !== deviceId) return;
            setReceived((prev) => ({
                deviceId,
                lines: appendDeviceLogLines(prev?.deviceId === deviceId ? prev.lines : [], lines),
            }));
        };
        const onEnd = ({ id }: { id: string }) => {
            if (id === deviceId) fail();
        };
        socket.on('attendance:device:logs', onLines);
        socket.on('attendance:device:logs:end', onEnd);
        socket.on('connect', watch);
        if (socket.connected) watch();
        return () => {
            live = false;
            socket.off('attendance:device:logs', onLines);
            socket.off('attendance:device:logs:end', onEnd);
            socket.off('connect', watch);
            socket.emit('attendance:device:logs:unwatch', { id: deviceId });
            setReceived(null);
        };
    }, [watching, deviceId]);

    const resetFailure = useCallback(() => setFailedId(null), []);

    return { lines: watching && received?.deviceId === deviceId ? received.lines : null, failed, resetFailure };
}
