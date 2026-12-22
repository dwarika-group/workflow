import { useState, useEffect, useMemo, useRef, startTransition } from 'react';
import type { RefObject } from 'react';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import { useContentDialogServerErrors } from 'components';
import { AttendanceService, isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import { withCreatedDevice, withPendingDevice, withSavedDevice } from 'features/attendance/devices/deviceList.model';
import type { AttendanceDevice, AttendanceDeviceOption } from 'features/attendance/shared/service/AttendanceService';
import type { DeviceInitialForm, DevicePendingChange } from 'features/attendance/devices/dialog/Device';
import { jsonEqual, replaceByIdStable } from 'utils/pagination';
import {
    getCachedDevices,
    cacheDevice,
    removeCachedDevice,
    reconcileCachedDevices,
} from 'features/attendance/devices/Device.cache';
import type { ModuleId } from 'routes/NavigationContext';
import { failureMessage } from 'services/apiClient';

export function useAttendanceDevices({
    page,
    canManageDevices,
    ownerId,
    currentDeviceIdRef,
    onCurrentDeviceRemoved,
    enqueue,
    setBusyMode,
}: {
    page: ModuleId;
    canManageDevices: boolean;
    ownerId: string | null;
    currentDeviceIdRef: RefObject<string | null>;
    onCurrentDeviceRemoved: () => void;
    enqueue: (opts: { message: string; immediate?: boolean }) => void;
    setBusyMode: () => () => void;
}) {
    const [deviceOptions, setDeviceOptions] = useState<AttendanceDevice[]>([]);
    const [recordDeviceOptions, setRecordDeviceOptions] = useState<AttendanceDeviceOption[]>([]);
    const [deviceRevision, setDeviceRevision] = useState(0);
    const pendingDevices = useIdSet();
    const pendingDeviceIdsRef = useRef(pendingDevices.ids);
    useEffect(() => {
        pendingDeviceIdsRef.current = pendingDevices.ids;
    }, [pendingDevices.ids]);
    const freshDeviceOwnerRef = useRef<string | null>(null);
    const ownerIdRef = useRef(ownerId);
    useEffect(() => {
        ownerIdRef.current = ownerId;
    }, [ownerId]);

    const [deviceDialogOpen, setDeviceDialogOpen] = useState(false);
    const [deviceDialogMode, setDeviceDialogMode] = useState<'create' | 'edit'>('create');
    const [deviceDialogTargetSnapshot, setDeviceDialogTarget] = useState<AttendanceDevice | null>(null);
    const [deviceDialogCreateData, setDeviceDialogCreateData] = useState<DeviceInitialForm | null>(null);
    const deviceDialogTarget = useMemo(
        () =>
            deviceDialogTargetSnapshot
                ? (deviceOptions.find((d) => d.id === deviceDialogTargetSnapshot.id) ?? deviceDialogTargetSnapshot)
                : null,
        [deviceDialogTargetSnapshot, deviceOptions],
    );
    const deviceServerErrors = useContentDialogServerErrors();

    const pendingRemoveIdRef = useRef<string | null>(null);
    const [dialogDeviceIds, setDialogDeviceIds] = useState<Partial<Record<'remove', string>>>({});
    const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);

    useEffect(() => {
        if (!ownerId) return;
        let cancelled = false;
        getCachedDevices(ownerId).then((cached) => {
            if (cancelled || freshDeviceOwnerRef.current === ownerId || cached.length === 0) return;
            startTransition(() => setRecordDeviceOptions(cached));
        });
        return () => {
            cancelled = true;
        };
    }, [ownerId]);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        if (page !== 'ATTENDANCE' || !ownerId) return;
        let cancelled = false;
        const load = async () => {
            const devices = canManageDevices ? await AttendanceService.listDevices() : null;
            const options = devices ?? (await AttendanceService.listRecordDeviceOptions());
            if (cancelled) return;
            freshDeviceOwnerRef.current = ownerId;
            startTransition(() => {
                setRecordDeviceOptions(options.map(({ id, name, timezone }) => ({ id, name, timezone })));
                setDeviceOptions((prev) => {
                    if (!devices) return [];
                    const pending = pendingDeviceIdsRef.current;
                    const confirmed = replaceByIdStable(prev, devices, jsonEqual);
                    const queuedById = new Map(
                        prev.filter((device) => pending.has(device.id)).map((device) => [device.id, device]),
                    );
                    const unsaved = prev.filter(({ id }) => isTempDeviceId(id));
                    return confirmed
                        .reduce(withCreatedDevice, unsaved)
                        .map((device) => queuedById.get(device.id) ?? device);
                });
            });
            void reconcileCachedDevices(ownerId, options);
        };
        void load().catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [page, ownerId, canManageDevices, reconnectTick, deviceRevision]);

    useSocketEvents(
        {
            'attendance:device:create': () => setDeviceRevision((revision) => revision + 1),
            'attendance:device:modify': () => setDeviceRevision((revision) => revision + 1),
            'attendance:device:remove': ({ id }) => {
                setDeviceOptions((prev) => prev.filter((d) => d.id !== id));
                setRecordDeviceOptions((prev) => prev.filter((d) => d.id !== id));
                if (currentDeviceIdRef.current === id) onCurrentDeviceRemoved();
                if (ownerIdRef.current) void removeCachedDevice(ownerIdRef.current, id);
                setDeviceRevision((revision) => revision + 1);
            },
        },
        [],
    );

    const handleCreateDevice = () => {
        setDeviceDialogMode('create');
        setDeviceDialogTarget(null);
        setDeviceDialogCreateData(null);
        setDeviceDialogOpen(true);
        deviceServerErrors.clear();
    };

    const handleEditDevice = async (id: string) => {
        const dev = deviceOptions.find((d) => d.id === id);
        if (!dev) return;
        setDeviceDialogMode('edit');
        setDeviceDialogTarget(dev);
        setDeviceDialogCreateData(null);
        setDeviceDialogOpen(true);
        deviceServerErrors.clear();
    };

    const handleDeviceSave = (device: AttendanceDevice, replacingId?: string) => {
        setDeviceDialogOpen(false);
        setDeviceOptions((prev) => withSavedDevice(prev, device, replacingId));
        pendingDevices.remove(device.id);
        if (ownerIdRef.current) void cacheDevice(ownerIdRef.current, device);
    };

    const handleDevicePending = (change: DevicePendingChange) => {
        setDeviceOptions((prev) => withPendingDevice(prev, change));
        if (change.kind === 'drop') return;
        const { device } = change;
        if (isTempDeviceId(device.id)) return;
        if (change.kind === 'show') pendingDevices.add(device.id);
        else pendingDevices.remove(device.id);
    };

    const handleDeviceRestore = (payload: DeviceInitialForm) => {
        setDeviceDialogMode('create');
        setDeviceDialogTarget(null);
        setDeviceDialogCreateData(payload);
        setDeviceDialogOpen(true);
        deviceServerErrors.restore();
    };

    const handleDeviceEditRestore = (device: AttendanceDevice, payload: DeviceInitialForm) => {
        setDeviceDialogMode('edit');
        setDeviceDialogTarget(device);
        setDeviceDialogCreateData(payload);
        setDeviceDialogOpen(true);
        deviceServerErrors.restore();
    };

    const handleRemoveDevice = async (id: string) => {
        pendingRemoveIdRef.current = id;
        setDialogDeviceIds({ remove: id });
        setRemoveConfirmOpen(true);
    };

    const handleConfirmRemove = async () => {
        const id = pendingRemoveIdRef.current;
        if (!id) return;
        pendingRemoveIdRef.current = null;
        setRemoveConfirmOpen(false);
        const release = setBusyMode();
        try {
            await AttendanceService.removeDevice(id);
            setDeviceOptions((prev) => prev.filter((d) => d.id !== id));
            if (currentDeviceIdRef.current === id) onCurrentDeviceRemoved();
            if (ownerIdRef.current) void removeCachedDevice(ownerIdRef.current, id);
        } catch (e) {
            enqueue({ message: failureMessage(e, 'Failed to remove device'), immediate: true });
        } finally {
            release();
        }
    };

    const handleCancelRemove = () => {
        pendingRemoveIdRef.current = null;
        setRemoveConfirmOpen(false);
    };

    return {
        deviceOptions: canManageDevices ? deviceOptions : [],
        reportDeviceOptions: canManageDevices && deviceOptions.length ? deviceOptions : recordDeviceOptions,
        pendingDeviceIds: pendingDevices.ids,
        handleDevicePending,
        deviceDialogOpen,
        setDeviceDialogOpen,
        deviceDialogMode,
        deviceDialogTarget,
        deviceDialogCreateData,
        deviceServerErrors: deviceServerErrors.serverErrors,
        onDeviceSaveFailure: deviceServerErrors.captureFailure,
        dialogDeviceIds,
        removeConfirmOpen,
        handleCreateDevice,
        handleEditDevice,
        handleDeviceSave,
        handleDeviceRestore,
        handleDeviceEditRestore,
        handleRemoveDevice,
        handleConfirmRemove,
        handleCancelRemove,
    };
}
