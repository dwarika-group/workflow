import { useState, useEffect, useMemo, useRef } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useStoredList } from 'hooks/useStoredList';
import { AttendanceService, isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import type {
    AttendanceDeviceScreensaver,
    StoredDeviceScreensaver,
} from 'features/attendance/shared/service/AttendanceService';
import { failureMessage } from 'services/apiClient';
import {
    DEVICE_SCREENSAVERS_STORE,
    replaceDeviceScreensavers,
    updateDeviceScreensavers,
    upsertDeviceScreensaver,
} from 'features/attendance/devices/Device.cache';

type UpdateScreensavers = (screensavers: StoredDeviceScreensaver[]) => StoredDeviceScreensaver[];

const EMPTY: AttendanceDeviceScreensaver[] = [];

export function useDeviceScreensavers(isOpen: boolean, deviceId: string | null | undefined) {
    const { user } = useAuthContext();
    const { enqueue } = useToastContext();
    const ownerId = user?.id;
    const reconnectTick = useSocketReconnectTick();
    const liveDeviceId = deviceId && !isTempDeviceId(deviceId) ? deviceId : null;

    const stored = useStoredList<StoredDeviceScreensaver>(ownerId ?? null, DEVICE_SCREENSAVERS_STORE);
    const [loadedFor, setLoadedFor] = useState<string | null>(null);
    const requestRef = useRef<{ deviceId: string; updates: UpdateScreensavers[] } | null>(null);

    useEffect(() => {
        if (!isOpen || !ownerId || !liveDeviceId) return;
        const request = { deviceId: liveDeviceId, updates: [] as UpdateScreensavers[] };
        requestRef.current = request;
        void AttendanceService.listDeviceScreensavers(liveDeviceId)
            .then(async (fetched) => {
                if (requestRef.current !== request) return;
                const rows = fetched.map((screensaver) => ({ ...screensaver, device_id: liveDeviceId }));
                await updateDeviceScreensavers(ownerId, (list) =>
                    request.updates.reduce(
                        (next, update) => update(next),
                        replaceDeviceScreensavers(list, liveDeviceId, rows),
                    ),
                );
                setLoadedFor(liveDeviceId);
            })
            .catch((error: unknown) => {
                if (requestRef.current !== request) return;
                setLoadedFor(liveDeviceId);
                enqueue({ message: failureMessage(error, 'Failed to load screensavers') });
            })
            .finally(() => {
                if (requestRef.current === request) requestRef.current = null;
            });
        return () => {
            if (requestRef.current === request) requestRef.current = null;
        };
    }, [isOpen, ownerId, liveDeviceId, reconnectTick, enqueue]);

    const updateScreensavers = (target: string, update: UpdateScreensavers) => {
        if (!ownerId) return;
        const request = requestRef.current;
        if (request && request.deviceId === target) request.updates.push(update);
        void updateDeviceScreensavers(ownerId, update);
    };

    useSocketEvents(
        {
            'attendance:device:screensavers:create': ({ device_id, screensaver }) => {
                if (device_id !== liveDeviceId) return;
                updateScreensavers(device_id, (list) => upsertDeviceScreensaver(list, { ...screensaver, device_id }));
            },
            'attendance:device:screensavers:modify': ({ device_id, screensaver }) => {
                if (device_id !== liveDeviceId) return;
                updateScreensavers(device_id, (list) => upsertDeviceScreensaver(list, { ...screensaver, device_id }));
            },
            'attendance:device:screensavers:remove': ({ device_id, id }) => {
                if (device_id !== liveDeviceId) return;
                updateScreensavers(device_id, (list) => list.filter((item) => item.id !== id));
            },
        },
        [liveDeviceId, ownerId],
    );

    const screensavers = useMemo(() => {
        if (!liveDeviceId) return EMPTY;
        const own = stored.filter((item) => item.device_id === liveDeviceId);
        return own.length ? own.map(({ id, name, data }) => ({ id, name, data })) : EMPTY;
    }, [stored, liveDeviceId]);

    return {
        screensavers,
        loading: isOpen && !!liveDeviceId && loadedFor !== liveDeviceId && screensavers.length === 0,
    };
}
