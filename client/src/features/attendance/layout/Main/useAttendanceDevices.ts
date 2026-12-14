import { useState, useEffect, useLayoutEffect, useMemo, useRef, startTransition } from 'react';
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
import { BMP_URLS, CHUNK_SIZE, appendLogLine, waitOutMinDuration } from './AttendanceLayout.model';
import { startDeviceLogStream } from './deviceLogStream';
import type { PendingRemove, PendingBleTarget, BleMessage } from './AttendanceLayout.types';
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
    const [pendingBleDevice, setPendingBleDevice] = useState<BluetoothDevice | null>(null);

    const pendingRemoveRef = useRef<PendingRemove | null>(null);
    const [dialogDeviceIds, setDialogDeviceIds] = useState<
        Partial<Record<'remove' | 'repair' | 'restore' | 'employees' | 'log', string>>
    >({});
    const bindDeviceDialog = (dialog: keyof typeof dialogDeviceIds, id: string) =>
        setDialogDeviceIds((prev) => ({ ...prev, [dialog]: id }));
    const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);

    const repairPendingRef = useRef<PendingBleTarget | null>(null);
    const [repairConfirmOpen, setRepairConfirmOpen] = useState(false);

    const restorePendingRef = useRef<PendingBleTarget | null>(null);
    const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);

    const [employeesDialogOpen, setEmployeesDialogOpen] = useState(false);
    const [preloadedEmployeeIds, setPreloadedEmployeeIds] = useState<string[] | null>(null);
    const [cachedBleDevice, setCachedBleDevice] = useState<BluetoothDevice | null>(null);
    const cachedBleDeviceRef = useRef<BluetoothDevice | null>(null);
    const cachedDeviceIdRef = useRef<string | null>(null);

    const logEndRef = useRef<HTMLDivElement>(null);
    const [logDialogOpen, setLogDialogOpen] = useState(false);
    const [logDialogTitle, setLogDialogTitle] = useState('');
    const [logContent, setLogContent] = useState<string[]>([]);
    const [logDone, setLogDone] = useState(false);

    useLayoutEffect(() => {
        logEndRef.current?.scrollIntoView({ behavior: 'instant' });
    }, [logContent]);

    const debugStopRef = useRef<(() => void) | null>(null);

    const stopDebugStream = () => {
        const stop = debugStopRef.current;
        debugStopRef.current = null;
        stop?.();
    };

    useEffect(() => () => stopDebugStream(), []);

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

    const connectDeviceBle = async (bleDevice: BluetoothDevice) => {
        const serviceUuid = import.meta.env.VITE_BLE_SERVICE_UUID as string;
        const rxUuid = import.meta.env.VITE_BLE_RX_UUID as string;
        const txUuid = import.meta.env.VITE_BLE_TX_UUID as string;
        if (!bleDevice.gatt) throw new Error('Bluetooth not available');
        const server = await bleDevice.gatt.connect();
        const service = await server.getPrimaryService(serviceUuid);
        const txChar = await service.getCharacteristic(txUuid);
        const rxChar = await service.getCharacteristic(rxUuid);
        await txChar.startNotifications();
        return { txChar, rxChar };
    };

    const pingDevice = (
        txChar: BluetoothRemoteGATTCharacteristic,
        rxChar: BluetoothRemoteGATTCharacteristic,
    ): Promise<BleMessage> =>
        new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Device timed out')), 10000);
            const handler = (e: Event) => {
                try {
                    const msg = JSON.parse(
                        new TextDecoder().decode((e.target as BluetoothRemoteGATTCharacteristic).value),
                    );
                    clearTimeout(timeout);
                    txChar.removeEventListener('characteristicvaluechanged', handler);
                    resolve(msg);
                } catch {}
            };
            txChar.addEventListener('characteristicvaluechanged', handler);
            rxChar.writeValue(new TextEncoder().encode(JSON.stringify({ action: 'ping' }))).catch((e: Error) => {
                clearTimeout(timeout);
                reject(e);
            });
        });

    const identityMatches = (ping: BleMessage, dev?: AttendanceDevice | null): boolean =>
        !!dev &&
        ping.device_id === dev.id &&
        ping.mac_address === dev.mac_address &&
        ping.serial_number === dev.serial_number;

    const handleCreateDevice = async () => {
        const bt = navigator.bluetooth;
        if (!bt) {
            enqueue({ message: 'Bluetooth not available' });
            return;
        }
        try {
            const serviceUuid = import.meta.env.VITE_BLE_SERVICE_UUID as string;
            const device: BluetoothDevice = await bt.requestDevice({ filters: [{ services: [serviceUuid] }] });
            setPendingBleDevice(device);
            setDeviceDialogMode('create');
            setDeviceDialogTarget(null);
            setDeviceDialogCreateData(null);
            setDeviceDialogOpen(true);
            deviceServerErrors.clear();
        } catch (e: unknown) {
            const err = e as DOMException;
            if (err.name === 'NotFoundError' || err.name === 'AbortError') return;
            console.error('[BLE] requestDevice failed:', e);
            enqueue({ message: failureMessage(err, 'Bluetooth scan failed') });
        }
    };

    const getBleDevice = async (id: string): Promise<BluetoothDevice | null> => {
        if (cachedDeviceIdRef.current === id && cachedBleDeviceRef.current?.gatt?.connected) {
            return cachedBleDeviceRef.current;
        }
        if (cachedDeviceIdRef.current !== id && cachedBleDeviceRef.current) {
            try {
                cachedBleDeviceRef.current.gatt?.disconnect();
            } catch {}
        }
        const bt = navigator.bluetooth;
        if (!bt) {
            enqueue({ message: 'Bluetooth not available' });
            return null;
        }
        try {
            const serviceUuid = import.meta.env.VITE_BLE_SERVICE_UUID as string;
            const device: BluetoothDevice = await bt.requestDevice({ filters: [{ services: [serviceUuid] }] });
            cachedDeviceIdRef.current = id;
            cachedBleDeviceRef.current = device;
            setCachedBleDevice(device);
            return device;
        } catch (e: unknown) {
            const err = e as DOMException;
            if (err.name !== 'NotFoundError' && err.name !== 'AbortError') {
                console.error('[BLE] requestDevice failed:', e);
                enqueue({ message: failureMessage(err, 'Bluetooth scan failed') });
            }
            return null;
        }
    };

    const handleEditDevice = async (id: string) => {
        const dev = deviceOptions.find((d) => d.id === id);
        if (!dev) return;
        const device = await getBleDevice(id);
        if (!device) return;

        const release = setBusyMode();
        try {
            const { txChar, rxChar } = await connectDeviceBle(device);
            const ping = await pingDevice(txChar, rxChar);

            if (!identityMatches(ping, dev)) {
                try {
                    device.gatt?.disconnect();
                } catch {}
                enqueue({ message: 'Device ID did not match', immediate: true });
                return;
            }

            setPendingBleDevice(device);
            setDeviceDialogMode('edit');
            setDeviceDialogTarget(dev);
            setDeviceDialogCreateData(null);
            setDeviceDialogOpen(true);
            deviceServerErrors.clear();
        } catch {
            enqueue({ message: 'Failed to connect to device', immediate: true });
        } finally {
            release();
        }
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
        const bleDevice = await getBleDevice(id);
        if (!bleDevice) return;
        pendingRemoveRef.current = { id, bleDevice, rxChar: null, txChar: null };
        bindDeviceDialog('remove', id);
        setRemoveConfirmOpen(true);
    };

    const handleConfirmRemove = async () => {
        const pending = pendingRemoveRef.current;
        if (!pending) return;
        const dev = deviceOptions.find((d) => d.id === pending.id);
        setRemoveConfirmOpen(false);
        setLogContent([]);
        setLogDone(false);
        setLogDialogTitle('Remove device');
        bindDeviceDialog('log', pending.id);
        setLogDialogOpen(true);

        const log = (line: string) => setLogContent((prev) => [...prev, line]);
        const release = setBusyMode();

        try {
            log('> connecting...');
            const { txChar, rxChar } = await connectDeviceBle(pending.bleDevice);

            log('> connected — ' + pending.bleDevice.name);

            const ping = await pingDevice(txChar, rxChar);

            if (!identityMatches(ping, dev)) {
                try {
                    pending.bleDevice.gatt?.disconnect();
                } catch {}
                log('! device identity mismatch');
                enqueue({ message: 'Device ID did not match', immediate: true });
                setLogDone(true);
                return;
            }

            log('> identity verified');
            const taskStartedAt = Date.now();
            log('> sending reset command...');
            const progressIdxRef = { current: -1 };

            await new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(() => reject(new Error('Device timed out')), 60000);
                const done = () => {
                    clearTimeout(timeout);
                    resolve();
                };

                txChar.addEventListener('characteristicvaluechanged', (e: Event) => {
                    try {
                        const msg = JSON.parse(
                            new TextDecoder().decode((e.target as BluetoothRemoteGATTCharacteristic).value),
                        );
                        if (msg.action === 'reset' && msg.done) {
                            log('> reset complete');
                            done();
                        } else if (msg.action === 'reset' && msg.success) {
                            log('> device acknowledged');
                        } else if (msg.action === 'reset' && !msg.success) {
                            clearTimeout(timeout);
                            reject(new Error('Device identity verification failed.'));
                        } else if (msg.action === 'reset_log') {
                            log(`  ${msg.message}`);
                        } else if (msg.action === 'reset_progress') {
                            if (progressIdxRef.current === -1) {
                                setLogContent((prev) => {
                                    progressIdxRef.current = prev.length;
                                    return [...prev, `  [${msg.current}/${msg.total}] deleting fingerprints`];
                                });
                            } else {
                                setLogContent((prev) => {
                                    const next = [...prev];
                                    next[progressIdxRef.current] =
                                        `  [${msg.current}/${msg.total}] deleting fingerprints`;
                                    return next;
                                });
                            }
                        }
                    } catch {}
                });

                rxChar.writeValue(new TextEncoder().encode(JSON.stringify({ action: 'reset', device_id: pending.id })));
            });

            await waitOutMinDuration(taskStartedAt, 5000);
            log('> sending restart command...');
            try {
                await rxChar.writeValue(new TextEncoder().encode(JSON.stringify({ action: 'restart' })));
            } catch {}
            try {
                pending.bleDevice.gatt?.disconnect();
            } catch {}
            log('> device restarted');
            log('> removing from system...');
            await AttendanceService.removeDevice(pending.id);
            setDeviceOptions((prev) => prev.filter((d) => d.id !== pending.id));
            if (currentDeviceIdRef.current === pending.id) onCurrentDeviceRemoved();
            if (ownerIdRef.current) void removeCachedDevice(ownerIdRef.current, pending.id);
            log('$ reset complete ✓');
            setLogDone(true);
        } catch (err) {
            const e = err as Error;
            log('! error: ' + (e.message || 'Reset failed.'));
            setLogDone(true);
        } finally {
            pendingRemoveRef.current = null;
            release();
        }
    };

    const handleCancelRemove = () => {
        const pending = pendingRemoveRef.current;
        if (pending?.bleDevice && pending.bleDevice !== cachedBleDeviceRef.current) {
            try {
                pending.bleDevice.gatt?.disconnect();
            } catch {}
        }
        pendingRemoveRef.current = null;
        setRemoveConfirmOpen(false);
    };

    const handleRepairDevice = async (id: string) => {
        const bleDevice = await getBleDevice(id);
        if (!bleDevice) return;
        repairPendingRef.current = { id, bleDevice };
        bindDeviceDialog('repair', id);
        setRepairConfirmOpen(true);
    };

    const handleCancelRepair = () => {
        const pending = repairPendingRef.current;
        if (pending?.bleDevice && pending.bleDevice !== cachedBleDeviceRef.current) {
            try {
                pending.bleDevice.gatt?.disconnect();
            } catch {}
        }
        repairPendingRef.current = null;
        setRepairConfirmOpen(false);
    };

    const handleConfirmRepair = async () => {
        const pending = repairPendingRef.current;
        if (!pending) return;
        const dev = deviceOptions.find((d) => d.id === pending.id);
        setRepairConfirmOpen(false);
        setLogContent([]);
        setLogDone(false);
        setLogDialogTitle('Repair device');
        bindDeviceDialog('log', pending.id);
        setLogDialogOpen(true);

        const log = (line: string) => setLogContent((prev) => [...prev, line]);
        const release = setBusyMode();

        try {
            log('> connecting...');
            const { txChar, rxChar } = await connectDeviceBle(pending.bleDevice);

            log('> connected — ' + pending.bleDevice.name);

            const identityPing = await pingDevice(txChar, rxChar);
            if (!identityMatches(identityPing, dev)) {
                try {
                    pending.bleDevice.gatt?.disconnect();
                } catch {}
                log('! device identity mismatch');
                enqueue({ message: 'Device ID did not match', immediate: true });
                setLogDone(true);
                return;
            }
            log('> identity verified');
            const taskStartedAt = Date.now();

            let backupContent = '';

            let pendingResolve: ((msg: BleMessage) => void) | null = null;
            txChar.addEventListener('characteristicvaluechanged', (e: Event) => {
                try {
                    const msg = JSON.parse(
                        new TextDecoder().decode((e.target as BluetoothRemoteGATTCharacteristic).value),
                    );
                    if (pendingResolve) {
                        pendingResolve(msg);
                        pendingResolve = null;
                    }
                } catch {}
            });

            const send = (payload: object): Promise<BleMessage> =>
                new Promise((resolve, reject) => {
                    const timeout = setTimeout(() => {
                        pendingResolve = null;
                        reject(new Error('Device response timed out'));
                    }, 15000);
                    pendingResolve = (msg) => {
                        clearTimeout(timeout);
                        resolve(msg);
                    };
                    rxChar.writeValue(new TextEncoder().encode(JSON.stringify(payload))).catch((e: Error) => {
                        clearTimeout(timeout);
                        pendingResolve = null;
                        reject(e);
                    });
                });

            const sendChunk = (payload: object): Promise<void> =>
                rxChar.writeValue(new TextEncoder().encode(JSON.stringify(payload)));

            log('> fetching backup...');
            const backupRes = await send({ action: 'get_backup' });
            backupContent = backupRes?.content ?? '';
            const backupLines = backupContent.split('\n').filter((l: string) => l.trim());
            if (backupLines.length > 0) {
                log(`> backup: ${backupLines.length} record(s) found`);
            } else {
                log('> backup: empty');
            }

            log('> formatting SD structure...');
            await send({ action: 'repair' });
            log('> SD ready');

            log('> restoring backup...');
            await send({ action: 'restore_backup', content: backupContent });
            const backupLines2 = backupContent.split('\n').filter((l: string) => l.trim());
            log(`> restored ${backupLines2.length} record(s) to employees.csv and backup.csv`);

            const bmpEntries = Object.entries(BMP_URLS).sort(([a], [b]) => a.localeCompare(b));
            log(`> sending ${bmpEntries.length} files...`);

            for (const [i, [key, url]] of bmpEntries.entries()) {
                const filename = key.split('/').pop()!;
                const buffer = await fetch(url).then((r) => r.arrayBuffer());
                const bytes = new Uint8Array(buffer);

                await send({ action: 'file_start', path: `/megatron/bmp/${filename}`, size: bytes.length });

                for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
                    const slice = bytes.slice(offset, offset + CHUNK_SIZE);
                    let binary = '';
                    for (let k = 0; k < slice.length; k++) binary += String.fromCharCode(slice[k]);
                    await sendChunk({ action: 'file_chunk', data: btoa(binary) });
                }

                await send({ action: 'file_end' });

                const idx = String(i + 1).padStart(2, '0');
                const total = String(bmpEntries.length).padStart(2, '0');
                log(`  [${idx}/${total}] ${filename.padEnd(24)} ${bytes.length}B`);
            }

            log('> finalising...');
            await send({ action: 'repair_done' });
            await waitOutMinDuration(taskStartedAt, 5000);
            log('> sending restart command...');
            try {
                await rxChar.writeValue(new TextEncoder().encode(JSON.stringify({ action: 'restart' })));
            } catch {}
            try {
                pending.bleDevice.gatt?.disconnect();
            } catch {}
            log('$ repair complete ✓');
            setLogDone(true);
        } catch (err) {
            const e = err as Error;
            log('! error: ' + (e.message || 'Repair failed.'));
            setLogDone(true);
        } finally {
            repairPendingRef.current = null;
            release();
        }
    };

    const handleDeviceEmployees = async (id: string): Promise<void> => {
        const device = await getBleDevice(id);
        if (!device) return;
        const dev = deviceOptions.find((d) => d.id === id);

        const release = setBusyMode();
        try {
            const { txChar, rxChar } = await connectDeviceBle(device);

            const identityPing = await pingDevice(txChar, rxChar);
            if (!identityMatches(identityPing, dev)) {
                try {
                    device.gatt?.disconnect();
                } catch {}
                enqueue({ message: 'Device ID did not match', immediate: true });
                return;
            }

            let pendingResolve: ((msg: BleMessage) => void) | null = null;
            const onMsg = (e: Event) => {
                try {
                    const msg = JSON.parse(
                        new TextDecoder().decode((e.target as BluetoothRemoteGATTCharacteristic).value),
                    );
                    if (pendingResolve) {
                        const r = pendingResolve;
                        pendingResolve = null;
                        r(msg);
                    }
                } catch {}
            };
            txChar.addEventListener('characteristicvaluechanged', onMsg);

            const ids: string[] = [];
            await new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(() => {
                    txChar.removeEventListener('characteristicvaluechanged', onMsg);
                    reject(new Error('Device timed out'));
                }, 15000);
                const handleMsg = (msg: BleMessage) => {
                    if (msg.employee_id) ids.push(msg.employee_id);
                    if (msg.done) {
                        clearTimeout(timeout);
                        txChar.removeEventListener('characteristicvaluechanged', onMsg);
                        resolve();
                    } else {
                        pendingResolve = handleMsg;
                    }
                };
                pendingResolve = handleMsg;
                rxChar
                    .writeValue(new TextEncoder().encode(JSON.stringify({ action: 'list_employees' })))
                    .catch((e: Error) => {
                        clearTimeout(timeout);
                        reject(e);
                    });
            });

            setPreloadedEmployeeIds(ids);
            bindDeviceDialog('employees', id);
            setEmployeesDialogOpen(true);
        } catch {
            enqueue({ message: 'Failed to fetch device employees', immediate: true });
        } finally {
            release();
        }
    };

    const handleRestoreDevice = async (id: string) => {
        const bleDevice = await getBleDevice(id);
        if (!bleDevice) return;
        restorePendingRef.current = { id, bleDevice };
        bindDeviceDialog('restore', id);
        setRestoreConfirmOpen(true);
    };

    const handleCancelRestore = () => {
        const pending = restorePendingRef.current;
        if (pending?.bleDevice && pending.bleDevice !== cachedBleDeviceRef.current) {
            try {
                pending.bleDevice.gatt?.disconnect();
            } catch {}
        }
        restorePendingRef.current = null;
        setRestoreConfirmOpen(false);
    };

    const handleConfirmRestore = async () => {
        const pending = restorePendingRef.current;
        if (!pending) return;
        const dev = deviceOptions.find((d) => d.id === pending.id);
        setRestoreConfirmOpen(false);
        setLogContent([]);
        setLogDone(false);
        setLogDialogTitle('Restore device');
        bindDeviceDialog('log', pending.id);
        setLogDialogOpen(true);

        const log = (line: string) => setLogContent((prev) => [...prev, line]);
        const release = setBusyMode();

        try {
            log('> connecting...');
            const { txChar, rxChar } = await connectDeviceBle(pending.bleDevice);

            log('> connected — ' + pending.bleDevice.name);

            const ping = await pingDevice(txChar, rxChar);
            if (!identityMatches(ping, dev)) {
                try {
                    pending.bleDevice.gatt?.disconnect();
                } catch {}
                log('! device identity mismatch');
                enqueue({ message: 'Device ID did not match', immediate: true });
                setLogDone(true);
                return;
            }

            log('> identity verified');
            const taskStartedAt = Date.now();
            log('> restoring from backup...');

            let count = 0;
            await new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(() => reject(new Error('Device timed out')), 15000);
                const handler = (e: Event) => {
                    try {
                        const msg = JSON.parse(
                            new TextDecoder().decode((e.target as BluetoothRemoteGATTCharacteristic).value),
                        );
                        if (msg.employee_id) count++;
                        if (msg.done) {
                            clearTimeout(timeout);
                            txChar.removeEventListener('characteristicvaluechanged', handler);
                            resolve();
                        }
                    } catch {}
                };
                txChar.addEventListener('characteristicvaluechanged', handler);
                rxChar.writeValue(new TextEncoder().encode(JSON.stringify({ action: 'restore' }))).catch((e: Error) => {
                    clearTimeout(timeout);
                    reject(e);
                });
            });

            log(`> ${count} employee record(s) restored`);
            await waitOutMinDuration(taskStartedAt, 5000);
            try {
                await rxChar.writeValue(new TextEncoder().encode(JSON.stringify({ action: 'restart' })));
            } catch {}
            try {
                pending.bleDevice.gatt?.disconnect();
            } catch {}
            log('$ restore complete ✓');
            setLogDone(true);
        } catch (err) {
            const e = err as Error;
            log('! error: ' + (e.message || 'Restore failed.'));
            setLogDone(true);
        } finally {
            restorePendingRef.current = null;
            release();
        }
    };

    const handleDebugDevice = async (id: string) => {
        const dev = deviceOptions.find((d) => d.id === id);
        if (!dev) return;
        stopDebugStream();
        const bleDevice = await getBleDevice(id);
        if (!bleDevice) return;

        const release = setBusyMode();
        try {
            const { txChar, rxChar } = await connectDeviceBle(bleDevice);
            const ping = await pingDevice(txChar, rxChar);

            if (!identityMatches(ping, dev)) {
                try {
                    bleDevice.gatt?.disconnect();
                } catch {}
                enqueue({ message: 'Device ID did not match', immediate: true });
                return;
            }

            setLogContent([]);
            debugStopRef.current = await startDeviceLogStream({
                bleDevice,
                txChar,
                rxChar,
                log: (line) => setLogContent((prev) => appendLogLine(prev, line)),
            });
            setLogDone(true);
            setLogDialogTitle('Debug device');
            bindDeviceDialog('log', id);
            setLogDialogOpen(true);
        } catch {
            enqueue({ message: 'Failed to connect to device', immediate: true });
        } finally {
            release();
        }
    };

    const handleCloseLogDialog = () => {
        stopDebugStream();
        setLogDialogOpen(false);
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
        pendingBleDevice,
        dialogDeviceIds,
        removeConfirmOpen,
        repairConfirmOpen,
        restoreConfirmOpen,
        employeesDialogOpen,
        setEmployeesDialogOpen,
        preloadedEmployeeIds,
        setPreloadedEmployeeIds,
        cachedBleDevice,
        logDialogOpen,
        setLogDialogOpen,
        logDialogTitle,
        logContent,
        logDone,
        logEndRef,
        handleCreateDevice,
        handleEditDevice,
        handleDeviceSave,
        handleDeviceRestore,
        handleDeviceEditRestore,
        handleRemoveDevice,
        handleConfirmRemove,
        handleCancelRemove,
        handleRepairDevice,
        handleCancelRepair,
        handleConfirmRepair,
        handleDeviceEmployees,
        handleRestoreDevice,
        handleCancelRestore,
        handleConfirmRestore,
        handleDebugDevice,
        handleCloseLogDialog,
    };
}
