import { useCallback, useEffect, useState } from 'react';
import socket from 'services/socketClient';
import {
    DEVICE_VITALS_STALE_MS,
    DEVICE_VITALS_WATCH_TIMEOUT_MS,
    DEVICE_VOLUME_TIMEOUT_MS,
    type DeviceRingerMode,
    type DeviceVitals,
    type DeviceVolumeDirection,
} from './deviceVitals';

interface DeviceVitalsState {
    vitals: DeviceVitals | null;
    failed: boolean;
    changingVolume: boolean;
    changeVolume: (direction: DeviceVolumeDirection) => Promise<boolean>;
    changingRinger: boolean;
    changeRinger: (mode: DeviceRingerMode) => Promise<boolean>;
    resetFailure: () => void;
}

export function useDeviceVitals(deviceId: string | null, active: boolean, connected: boolean): DeviceVitalsState {
    const [received, setReceived] = useState<{ deviceId: string; vitals: DeviceVitals } | null>(null);
    const [failedId, setFailedId] = useState<string | null>(null);
    const [changingVolume, setChangingVolume] = useState(false);
    const [changingRinger, setChangingRinger] = useState(false);
    const failed = deviceId !== null && failedId === deviceId;
    const watching = deviceId !== null && active && !failed;

    useEffect(() => {
        if (connected) setFailedId(null);
    }, [connected]);

    useEffect(() => {
        if (!deviceId) return;
        const clear = () => setFailedId(null);
        socket.on('connect', clear);
        return () => {
            socket.off('connect', clear);
        };
    }, [deviceId]);

    useEffect(() => {
        if (!watching || !deviceId) return;
        let live = true;
        let stale: ReturnType<typeof setTimeout> | undefined;
        const fail = () => {
            if (!live) return;
            live = false;
            setFailedId(deviceId);
        };
        const expectNext = () => {
            clearTimeout(stale);
            stale = setTimeout(fail, DEVICE_VITALS_STALE_MS);
        };
        const watch = () => {
            expectNext();
            socket
                .timeout(DEVICE_VITALS_WATCH_TIMEOUT_MS)
                .emitWithAck('attendance:device:vitals:watch', { id: deviceId })
                .then((ok) => {
                    if (!ok) fail();
                })
                .catch(fail);
        };
        const onVitals = ({ id, vitals }: { id: string; vitals: DeviceVitals }) => {
            if (!live || id !== deviceId) return;
            expectNext();
            setReceived({ deviceId, vitals });
        };
        const onEnd = ({ id }: { id: string }) => {
            if (id === deviceId) fail();
        };
        socket.on('attendance:device:vitals', onVitals);
        socket.on('attendance:device:vitals:end', onEnd);
        socket.on('connect', watch);
        if (socket.connected) watch();
        else expectNext();
        return () => {
            live = false;
            clearTimeout(stale);
            socket.off('attendance:device:vitals', onVitals);
            socket.off('attendance:device:vitals:end', onEnd);
            socket.off('connect', watch);
            socket.emit('attendance:device:vitals:unwatch', { id: deviceId });
            setReceived(null);
        };
    }, [watching, deviceId]);

    const changeVolume = useCallback(
        async (direction: DeviceVolumeDirection) => {
            if (!deviceId) return false;
            setChangingVolume(true);
            try {
                return await socket
                    .timeout(DEVICE_VOLUME_TIMEOUT_MS)
                    .emitWithAck('attendance:device:vitals:volume', { id: deviceId, direction });
            } catch {
                return false;
            } finally {
                setChangingVolume(false);
            }
        },
        [deviceId],
    );

    const changeRinger = useCallback(
        async (mode: DeviceRingerMode) => {
            if (!deviceId) return false;
            setChangingRinger(true);
            try {
                return await socket
                    .timeout(DEVICE_VOLUME_TIMEOUT_MS)
                    .emitWithAck('attendance:device:vitals:ringer', { id: deviceId, mode });
            } catch {
                return false;
            } finally {
                setChangingRinger(false);
            }
        },
        [deviceId],
    );

    const resetFailure = useCallback(() => setFailedId(null), []);

    return {
        vitals: watching && received?.deviceId === deviceId ? received.vitals : null,
        failed,
        changingVolume,
        changeVolume,
        changingRinger,
        changeRinger,
        resetFailure,
    };
}
