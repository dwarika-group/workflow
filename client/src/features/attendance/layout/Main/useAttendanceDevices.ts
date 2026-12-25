import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import type { RefObject } from 'react';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import { useStoredList } from 'hooks/useStoredList';
import { serverFieldErrorsOf, useDialog } from 'components';
import { enqueueUndoable } from 'providers/ToastProvider';
import type { ToastContextValue } from 'providers/ToastProvider/ToastProvider.types';
import { AttendanceService, isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import type { AttendanceDevice, AttendanceDeviceOption } from 'features/attendance/shared/service/AttendanceService';
import type { DeviceInitialForm, DeviceSavePayload } from 'features/attendance/devices/dialog/Device';
import { deviceScreensaverChanges } from 'features/attendance/devices/dialog/Device';
import {
    DEVICES_STORE,
    replaceDeviceScreensavers,
    updateDevices,
    updateDeviceScreensavers,
    upsertDeviceScreensaver,
} from 'features/attendance/devices/Device.cache';
import {
    applyDeviceActivities,
    clearDeviceActivities,
    forgetDeviceActivity,
    keepDeviceActivities,
    mergeDeviceActivities,
} from 'features/attendance/devices/devicePresence';
import { jsonEqual, mergeById, replaceByIdStable, restoreById, settleTempItems } from 'utils/pagination';
import type { ModuleId } from 'routes/NavigationContext';
import { ApiEndpoint, failureMessage, operationQueue } from 'services/apiClient';
import type { DeviceDialogInstance } from './AttendanceLayout.types';

const DEVICE_ENDPOINTS = new Set<string>([
    ApiEndpoint.attendance.createDevice,
    ApiEndpoint.attendance.updateDevice,
    ApiEndpoint.attendance.removeDevice,
]);

export function useAttendanceDevices({
    page,
    canManageDevices,
    ownerId,
    currentDeviceIdRef,
    onCurrentDeviceRemoved,
    onDevicesChanged,
    onDeviceRemoved,
    shownDevicesRef,
    enqueue,
}: {
    page: ModuleId;
    canManageDevices: boolean;
    ownerId: string | null;
    currentDeviceIdRef: RefObject<string | null>;
    onCurrentDeviceRemoved: () => void;
    onDevicesChanged: () => void;
    onDeviceRemoved: (id: string) => void;
    shownDevicesRef: RefObject<AttendanceDevice[]>;
    enqueue: ToastContextValue['enqueue'];
}) {
    const devices = useStoredList<AttendanceDevice>(ownerId, DEVICES_STORE);
    const ownerIdRef = useRef(ownerId);
    useEffect(() => {
        ownerIdRef.current = ownerId;
        return clearDeviceActivities;
    }, [ownerId]);
    const canManageDevicesRef = useRef(canManageDevices);
    useEffect(() => {
        canManageDevicesRef.current = canManageDevices;
    }, [canManageDevices]);
    const setDevices = useCallback((update: (list: AttendanceDevice[]) => AttendanceDevice[]) => {
        const owner = ownerIdRef.current;
        if (owner) void updateDevices(owner, (list) => keepDeviceActivities(list, update(list)));
    }, []);

    const pendingAdd = useIdSet();
    const pendingChange = useIdSet();
    const pendingTempIdsRef = useRef<string[]>([]);
    const [reloadTick, setReloadTick] = useState(0);
    const deviceDialog = useDialog<DeviceDialogInstance>();
    const removeConfirm = useDialog<string>();

    const onCurrentDeviceRemovedRef = useRef(onCurrentDeviceRemoved);
    useEffect(() => {
        onCurrentDeviceRemovedRef.current = onCurrentDeviceRemoved;
    }, [onCurrentDeviceRemoved]);
    const onDevicesChangedRef = useRef(onDevicesChanged);
    const onDeviceRemovedRef = useRef(onDeviceRemoved);
    useEffect(() => {
        onDevicesChangedRef.current = onDevicesChanged;
        onDeviceRemovedRef.current = onDeviceRemoved;
    }, [onDevicesChanged, onDeviceRemoved]);

    const removeLocal = useCallback(
        (id: string) => {
            setDevices((prev) => prev.filter((device) => device.id !== id));
            forgetDeviceActivity(id);
            const owner = ownerIdRef.current;
            if (owner) void updateDeviceScreensavers(owner, (list) => list.filter((item) => item.device_id !== id));
            onDeviceRemovedRef.current(id);
            if (currentDeviceIdRef.current === id) onCurrentDeviceRemovedRef.current();
        },
        [setDevices, currentDeviceIdRef],
    );

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        if (page !== 'ATTENDANCE' || !ownerId) return;
        let cancelled = false;
        const load = async () => {
            const fetched: AttendanceDevice[] = canManageDevices
                ? await AttendanceService.listDevices()
                : await AttendanceService.listRecordDeviceOptions();
            if (cancelled || ownerIdRef.current !== ownerId) return;
            setDevices((prev) => [
                ...replaceByIdStable(prev, fetched, jsonEqual),
                ...prev.filter(({ id }) => isTempDeviceId(id)),
            ]);
        };
        load().catch((error) => {
            if (!cancelled) enqueue({ message: failureMessage(error, 'Failed to load devices') });
        });
        return () => {
            cancelled = true;
        };
    }, [page, ownerId, canManageDevices, reconnectTick, reloadTick, setDevices, enqueue]);

    useEffect(
        () =>
            operationQueue.onReconciliation(
                ({ endpoint, status, params, optimisticIds }) => {
                    if (optimisticIds?.length)
                        setDevices((prev) => prev.filter(({ id }) => !optimisticIds.includes(id)));
                    onDevicesChangedRef.current();
                    if (endpoint === ApiEndpoint.attendance.removeDevice && (status === 204 || status === 404)) {
                        if (params?.id) removeLocal(params.id);
                        return;
                    }
                    setReloadTick((tick) => tick + 1);
                    const owner = ownerIdRef.current;
                    const deviceId = params?.id;
                    if (owner && deviceId && !isTempDeviceId(deviceId))
                        void AttendanceService.listDeviceScreensavers(deviceId)
                            .then((fetched) =>
                                updateDeviceScreensavers(owner, (list) =>
                                    replaceDeviceScreensavers(
                                        list,
                                        deviceId,
                                        fetched.map((screensaver) => ({ ...screensaver, device_id: deviceId })),
                                    ),
                                ),
                            )
                            .catch((error) =>
                                enqueue({ message: failureMessage(error, 'Failed to load screensavers') }),
                            );
                },
                ({ endpoint }) => DEVICE_ENDPOINTS.has(endpoint),
            ),
        [setDevices, removeLocal, enqueue],
    );

    useSocketEvents(
        {
            'attendance:device:create': ({ device }) => {
                const pendingTempIds = pendingTempIdsRef.current;
                setDevices((prev) => {
                    if (prev.some(({ id }) => id === device.id)) return prev;
                    const twin = prev.find(
                        (d) =>
                            pendingTempIds.includes(d.id) && d.name === device.name && d.timezone === device.timezone,
                    );
                    return twin ? prev.map((d) => (d.id === twin.id ? device : d)) : [...prev, device];
                });
                onDevicesChangedRef.current();
            },
            'attendance:device:modify': ({ device }) => {
                setDevices((prev) => mergeById(prev, [device]));
                onDevicesChangedRef.current();
            },
            'attendance:device:activity': ({ devices }) => {
                applyDeviceActivities(devices);
                if (canManageDevicesRef.current) setDevices((prev) => mergeDeviceActivities(prev, devices));
            },
            'attendance:device:remove': ({ id }) => {
                removeLocal(id);
                onDevicesChangedRef.current();
            },
        },
        [],
    );

    const handleCreateDevice = () => deviceDialog.open({ mode: 'create' });

    const findDevice = (id: string) =>
        devices.find((device) => device.id === id) ?? shownDevicesRef.current.find((device) => device.id === id);

    const handleEditDevice = async (id: string) => {
        const item = findDevice(id);
        if (item) deviceDialog.open({ mode: 'edit', item });
    };

    const saveScreensavers = async (
        saved: AttendanceDevice,
        form: DeviceInitialForm,
        screensaverFiles: Record<number, File> | undefined,
        previous: DeviceSavePayload['previousScreensavers'],
    ) => {
        const owner = ownerIdRef.current;
        const store = (update: Parameters<typeof updateDeviceScreensavers>[1]) => {
            if (owner) void updateDeviceScreensavers(owner, update);
        };
        const changes = deviceScreensaverChanges(form.screensavers, screensaverFiles ?? {}, previous);
        const rows = form.screensavers.map((row) => ({ ...row }));
        const failed: Record<number, File> = {};
        const serverErrors: Record<string, string[]> = {};
        let removeFailed = false;
        const report = (error: unknown, fallback: string, index?: number) => {
            const fields = serverFieldErrorsOf(error);
            if (index !== undefined && fields)
                Object.entries(fields).forEach(([field, messages]) => {
                    serverErrors[`screensavers.${index}.${field}`] = messages;
                });
            enqueue({ message: failureMessage(error, fallback), immediate: true });
        };
        for (const filename of changes.remove) {
            try {
                await AttendanceService.removeDeviceScreensaver(saved.id, filename);
                store((list) => list.filter((item) => !(item.device_id === saved.id && item.data === filename)));
            } catch (error) {
                removeFailed = true;
                report(error, 'Failed to remove screensaver');
            }
        }
        for (const { index, data, name } of changes.modify) {
            try {
                const screensaver = await AttendanceService.modifyDeviceScreensaver(saved.id, data, name);
                rows[index] = { ...screensaver };
                store((list) => upsertDeviceScreensaver(list, { ...screensaver, device_id: saved.id }));
            } catch (error) {
                report(error, 'Failed to update screensaver', index);
            }
        }
        for (const { index, name, file } of changes.create) {
            try {
                const screensaver = await AttendanceService.createDeviceScreensaver(saved.id, name, file);
                rows[index] = { ...screensaver };
                store((list) => upsertDeviceScreensaver(list, { ...screensaver, device_id: saved.id }));
            } catch (error) {
                failed[index] = file;
                report(error, 'Failed to upload screensaver', index);
            }
        }
        if (!removeFailed && !Object.keys(failed).length && !Object.keys(serverErrors).length) return;
        deviceDialog.open({
            mode: 'edit',
            item: saved,
            createData: { ...form, screensavers: rows },
            forceEnable: true,
            pendingScreensaverFiles: failed,
            serverErrors,
        });
    };

    const createDevice = ({ form, data, screensaverFiles }: DeviceSavePayload) => {
        const tempId = `temp_device_${Date.now()}`;
        const temp: AttendanceDevice = { id: tempId, ...data, created_at: new Date().toISOString() };
        setDevices((prev) => [...prev, temp]);
        pendingAdd.add(tempId);
        pendingTempIdsRef.current.push(tempId);
        let queued = false;
        enqueueUndoable(enqueue, {
            message: 'Device will be created',
            failure: 'Failed to create device',
            commit: () => AttendanceService.createDevice(data, [tempId]),
            onSuccess: (created) => {
                if (created === undefined) {
                    queued = true;
                    return;
                }
                setDevices((prev) =>
                    created ? settleTempItems(prev, [tempId], [created]) : prev.filter(({ id }) => id !== tempId),
                );
                if (created) void saveScreensavers(created, form, screensaverFiles, []);
            },
            revert: () => setDevices((prev) => prev.filter(({ id }) => id !== tempId)),
            pending: [{ employeeId: ownerId, store: DEVICES_STORE, ids: [tempId] }],
            settle: () => {
                if (queued) return;
                pendingAdd.remove(tempId);
                pendingTempIdsRef.current = pendingTempIdsRef.current.filter((id) => id !== tempId);
                onDevicesChangedRef.current();
            },
            reopen: (error) =>
                deviceDialog.open({
                    mode: 'create',
                    createData: form,
                    forceEnable: true,
                    pendingScreensaverFiles: screensaverFiles,
                    serverErrors: serverFieldErrorsOf(error),
                }),
        });
    };

    const updateDevice = (
        target: AttendanceDevice,
        { form, data, screensaverFiles, previousScreensavers }: DeviceSavePayload,
    ) => {
        const previous = findDevice(target.id) ?? target;
        const edited: AttendanceDevice = { ...previous, ...data };
        setDevices((prev) => prev.map((device) => (device.id === previous.id ? edited : device)));
        pendingChange.add(previous.id);
        enqueueUndoable(enqueue, {
            message: 'Device will be updated',
            failure: 'Failed to update device',
            commit: () => AttendanceService.updateDevice(previous.id, data),
            onSuccess: (saved) => {
                if (saved === undefined) return;
                if (saved) {
                    setDevices((prev) => mergeById(prev, [saved]));
                    void saveScreensavers(saved, form, screensaverFiles, previousScreensavers);
                } else removeLocal(previous.id);
            },
            revert: () => setDevices((prev) => restoreById(prev, previous)),
            pending: [{ employeeId: ownerId, store: DEVICES_STORE, ids: [previous.id] }],
            settle: () => {
                pendingChange.remove(previous.id);
                onDevicesChangedRef.current();
            },
            reopen: (error) =>
                deviceDialog.open({
                    mode: 'edit',
                    item: previous,
                    createData: form,
                    forceEnable: true,
                    pendingScreensaverFiles: screensaverFiles,
                    serverErrors: serverFieldErrorsOf(error),
                }),
        });
    };

    const handleDeviceConfirm = (instance: DeviceDialogInstance, close: () => void, payload: DeviceSavePayload) => {
        close();
        if (instance.mode === 'edit' && instance.item) updateDevice(instance.item, payload);
        else createDevice(payload);
    };

    const handleRemoveDevice = async (id: string) => {
        if (findDevice(id)) removeConfirm.open(id);
    };

    const handleConfirmRemove = (id: string, close: () => void) => {
        close();
        const index = devices.findIndex((device) => device.id === id);
        const target = devices[index] ?? findDevice(id);
        if (!target) return;
        setDevices((prev) => prev.filter((device) => device.id !== id));
        enqueueUndoable(enqueue, {
            message: 'Device will be removed',
            failure: 'Failed to remove device',
            commit: () => AttendanceService.removeDevice(id),
            onSuccess: (removed) => {
                if (removed !== undefined) removeLocal(id);
            },
            revert: () => setDevices((prev) => restoreById(prev, target, index)),
            pending: [{ employeeId: ownerId, store: DEVICES_STORE, ids: [id] }],
            settle: () => onDevicesChangedRef.current(),
        });
    };

    const liveDeviceOf = ({ item, forceEnable }: DeviceDialogInstance) =>
        item && !forceEnable ? (findDevice(item.id) ?? item) : (item ?? null);

    const reportDeviceOptions = useMemo<AttendanceDeviceOption[]>(
        () =>
            devices
                .filter(({ id }) => !isTempDeviceId(id))
                .map(({ id, name, timezone, status }) => ({ id, name, timezone, status })),
        [devices],
    );

    const pendingDeviceIds = useMemo(
        () => (pendingChange.ids.size === 0 ? pendingAdd.ids : new Set([...pendingAdd.ids, ...pendingChange.ids])),
        [pendingAdd.ids, pendingChange.ids],
    );

    return {
        deviceOptions: canManageDevices ? devices : [],
        reportDeviceOptions,
        pendingDeviceIds,
        deviceDialog,
        liveDeviceOf,
        removeConfirm,
        handleCreateDevice,
        handleEditDevice,
        handleDeviceConfirm,
        handleRemoveDevice,
        handleConfirmRemove,
    };
}
