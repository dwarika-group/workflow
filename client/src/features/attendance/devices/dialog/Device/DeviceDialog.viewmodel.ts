import { useState, useEffect, useMemo, useRef } from 'react';
import { useDialogSourceSync } from 'components';
import { useToastContext } from 'providers/ToastProvider';
import { API_ORIGIN } from 'services/apiOrigin';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { AttendanceService } from 'features/attendance/shared/service/AttendanceService';
import {
    BLE_SERVICE_UUID,
    BLE_RX_UUID,
    BLE_TX_UUID,
    RESPONSE_TIMEOUT_MS,
    RETRY_DELAY_MS,
    COUNTRIES,
    pickDefaultCountry,
    findCountryForTimezone,
    buildDeviceTimestamp,
    deviceFormFromDevice,
    rebaseDeviceForm,
} from './DeviceDialog.model';
import type { DeviceDialogProps, DeviceInitialForm } from './DeviceDialog.types';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import type { BleMessage } from 'features/attendance/layout/Main/AttendanceLayout.types';
import { failureMessage } from 'services/apiClient';

export function useDeviceDialogViewModel({
    isOpen,
    mode,
    initialData,
    initialDevice,
    initialCreateData,
    serverFieldErrors,
    onSave,
    onCancel,
    onRestore,
    onRestoreEdit,
    onSaveFailure,
    onPending,
}: DeviceDialogProps) {
    const { enqueue } = useToastContext();
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    const frozenMode = useFrozenWhileOpen(mode, isOpen);
    const isView = frozenMode === 'view';

    const [paired, setPaired] = useState(false);

    const [deviceName, setDeviceName] = useState('');
    const [serialNumber, setSerialNumber] = useState('');
    const [macAddress, setMacAddress] = useState('');
    const [wifiSsid, setWifiSsid] = useState('');
    const [wifiPassword, setWifiPassword] = useState('');
    const [countryCode, setCountryCode] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const countries = COUNTRIES;

    const initialFormRef = useRef<DeviceInitialForm>({
        deviceName: '',
        wifiSsid: '',
        wifiPassword: '',
        country_code: '',
    });

    const deviceForm = useMemo(() => (initialData ? deviceFormFromDevice(initialData) : null), [initialData]);

    useDialogSourceSync({
        isOpen,
        source: deviceForm,
        isDirty: () =>
            !isView &&
            JSON.stringify({ deviceName, wifiSsid, wifiPassword, country_code: countryCode }) !==
                JSON.stringify(initialFormRef.current),
        onChange: (incoming, previous) => {
            if (!incoming || !previous) return;
            if (isView) {
                setDeviceName(incoming.deviceName);
                setWifiSsid(incoming.wifiSsid || '—');
                setWifiPassword(incoming.wifiPassword);
                setCountryCode(incoming.country_code);
                return;
            }
            const next = rebaseDeviceForm(
                { deviceName, wifiSsid, wifiPassword, country_code: countryCode },
                previous,
                incoming,
            );
            setDeviceName(next.deviceName);
            setWifiSsid(next.wifiSsid);
            setWifiPassword(next.wifiPassword);
            setCountryCode(next.country_code);
            initialFormRef.current = incoming;
        },
    });

    const activeRef = useRef(false);
    const bgSaveActiveRef = useRef(false);
    const bleServerRef = useRef<BluetoothRemoteGATTServer | null>(null);
    const rxCharRef = useRef<BluetoothRemoteGATTCharacteristic | null>(null);
    const pendingResponseRef = useRef<((msg: BleMessage) => void) | null>(null);

    const sendMessage = (payload: object): Promise<BleMessage> => {
        if (!rxCharRef.current) return Promise.reject(new Error('Not connected'));
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                pendingResponseRef.current = null;
                reject(new Error('Device response timed out'));
            }, RESPONSE_TIMEOUT_MS);
            pendingResponseRef.current = (msg) => {
                clearTimeout(timeout);
                resolve(msg);
            };
            rxCharRef.current?.writeValue(new TextEncoder().encode(JSON.stringify(payload))).catch((e: Error) => {
                clearTimeout(timeout);
                pendingResponseRef.current = null;
                reject(e);
            });
        });
    };

    const connectLoop = async (device: BluetoothDevice) => {
        while (activeRef.current) {
            try {
                if (!device.gatt) return;
                const server = await device.gatt.connect();
                if (!activeRef.current) return;
                bleServerRef.current = server;

                const service = await server.getPrimaryService(BLE_SERVICE_UUID);
                if (!activeRef.current) return;

                const txChar = await service.getCharacteristic(BLE_TX_UUID);
                const rxChar = await service.getCharacteristic(BLE_RX_UUID);
                rxCharRef.current = rxChar;

                await txChar.startNotifications();
                txChar.addEventListener('characteristicvaluechanged', (e: Event) => {
                    try {
                        const msg = JSON.parse(
                            new TextDecoder().decode((e.target as BluetoothRemoteGATTCharacteristic).value),
                        );
                        if (pendingResponseRef.current) {
                            pendingResponseRef.current(msg);
                            pendingResponseRef.current = null;
                        }
                    } catch {}
                });

                if (mode !== 'edit') {
                    const response = await sendMessage({ action: 'ping' });
                    if (!activeRef.current) return;
                    setMacAddress(response.mac_address ?? '');
                    setSerialNumber(response.serial_number ?? '');
                    if (mode === 'create') setWifiSsid(response.wifi_ssid_suggestion ?? '');
                }

                setPaired(true);
                return;
            } catch {
                bleServerRef.current = null;
                rxCharRef.current = null;
                if (!activeRef.current) return;
                await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
            }
        }
    };

    useEffect(() => {
        if (isOpen) {
            bgSaveActiveRef.current = false;
            activeRef.current = true;
            setPaired(false);
            setMacAddress('');
            setSerialNumber('');
            setShowPassword(false);
            setFieldErrors(flattenFieldErrors(serverFieldErrors));
            if (frozenMode === 'view' && initialData) {
                setDeviceName(initialData.name);
                setSerialNumber(initialData.serial_number || '—');
                setMacAddress(initialData.mac_address || '—');
                setWifiSsid(initialData.wifi_ssid || '—');
                setWifiPassword(initialData.wifi_password || '');
                setCountryCode(findCountryForTimezone(initialData.timezone)?.code ?? '');
                setPaired(true);
            } else {
                if (frozenMode === 'edit' && initialData) {
                    if (initialCreateData) {
                        setDeviceName(initialCreateData.deviceName);
                        setWifiSsid(initialCreateData.wifiSsid);
                        setWifiPassword(initialCreateData.wifiPassword);
                        setCountryCode(initialCreateData.country_code);
                    } else {
                        setDeviceName(initialData.name);
                        setWifiSsid(initialData.wifi_ssid);
                        setWifiPassword(initialData.wifi_password);
                        setCountryCode(findCountryForTimezone(initialData.timezone)?.code ?? '');
                    }
                    setSerialNumber(initialData.serial_number);
                    setMacAddress(initialData.mac_address);
                    initialFormRef.current = deviceFormFromDevice(initialData);
                    setPaired(true);
                } else if (frozenMode === 'create' && initialCreateData) {
                    setDeviceName(initialCreateData.deviceName);
                    setWifiSsid(initialCreateData.wifiSsid);
                    setWifiPassword(initialCreateData.wifiPassword);
                    setCountryCode(initialCreateData.country_code);
                } else {
                    setDeviceName(initialDevice?.name ?? '');
                    setWifiSsid('');
                    setWifiPassword('');
                    setCountryCode('');
                }
                if (initialDevice) connectLoop(initialDevice);
            }
        } else {
            activeRef.current = false;
            if (!bgSaveActiveRef.current) {
                pendingResponseRef.current = null;
                rxCharRef.current = null;
                if (frozenMode !== 'edit') {
                    try {
                        initialDevice?.gatt?.disconnect();
                    } catch {}
                }
                bleServerRef.current = null;
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen || frozenMode !== 'create' || countryCode || countries.length === 0) return;
        setCountryCode(pickDefaultCountry(countries)?.code ?? '');
    }, [isOpen, frozenMode, countryCode, countries]);

    const clearFieldError = (field: string) =>
        setFieldErrors((prev) => {
            if (!(field in prev)) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });

    const handleSave = async () => {
        if (mode === 'create') {
            const payload = {
                deviceName: deviceName.trim(),
                wifiSsid: wifiSsid.trim(),
                wifiPassword,
                country_code: countryCode,
            };
            const capturedSerialNumber = serialNumber;
            const capturedMacAddress = macAddress;
            const selectedTimezone = countries.find((c) => c.code === countryCode)?.timezones[0];
            const gmtOffset = selectedTimezone?.offset;

            const tempDevice: AttendanceDevice = {
                id: `temp_device_${Date.now()}`,
                name: payload.deviceName,
                serial_number: capturedSerialNumber,
                mac_address: capturedMacAddress,
                wifi_ssid: payload.wifiSsid,
                wifi_password: payload.wifiPassword,
                timezone: selectedTimezone?.name ?? '',
                created_at: new Date().toISOString(),
            };

            bgSaveActiveRef.current = true;
            onCancel();
            onPending?.({ kind: 'show', device: tempDevice });

            enqueue({
                message: 'Device will be created',
                undo: true,
                onCommit: async () => {
                    let createdDevice: AttendanceDevice | null = null;
                    try {
                        createdDevice = await AttendanceService.createDevice({
                            name: payload.deviceName,
                            serial_number: capturedSerialNumber,
                            mac_address: capturedMacAddress,
                            wifi_ssid: payload.wifiSsid,
                            wifi_password: payload.wifiPassword,
                            timezone: selectedTimezone?.name ?? '',
                        });
                        const { timestamp, day_of_week } = buildDeviceTimestamp(gmtOffset);
                        const apiBase =
                            API_ORIGIN ||
                            `${window.location.protocol}//${window.location.hostname}:${import.meta.env.VITE_API_PORT}`;
                        const apiUrl = `${apiBase}/api/v1`;
                        await sendMessage({
                            action: 'provision',
                            device_id: createdDevice.id,
                            device_name: payload.deviceName,
                            wifi_ssid: payload.wifiSsid,
                            wifi_password: payload.wifiPassword,
                            api_url: apiUrl,
                            timestamp,
                            day_of_week,
                        });
                        try {
                            await rxCharRef.current?.writeValue(
                                new TextEncoder().encode(JSON.stringify({ action: 'restart' })),
                            );
                        } catch {}
                        activeRef.current = false;
                        try {
                            initialDevice?.gatt?.disconnect();
                        } catch {}
                        bgSaveActiveRef.current = false;
                        onSave?.(createdDevice, tempDevice.id);
                    } catch (e) {
                        if (createdDevice) {
                            try {
                                await AttendanceService.removeDevice(createdDevice.id);
                            } catch {}
                        }
                        activeRef.current = false;
                        try {
                            initialDevice?.gatt?.disconnect();
                        } catch {}
                        bgSaveActiveRef.current = false;
                        onPending?.({ kind: 'drop', id: tempDevice.id });
                        const isRegistered =
                            !createdDevice &&
                            e instanceof Error &&
                            e.message.toLowerCase().includes('already registered');
                        onSaveFailure?.(e);
                        enqueue({
                            message: isRegistered ? 'Device already exists.' : 'Failed to connect to device',
                            immediate: true,
                        });
                        throw e;
                    }
                },
                onUndo: () => {
                    activeRef.current = false;
                    bgSaveActiveRef.current = false;
                    onPending?.({ kind: 'drop', id: tempDevice.id });
                },
                restore: () => onRestore?.(payload),
            });
            return;
        }

        const payload = {
            deviceName: deviceName.trim(),
            wifiSsid: wifiSsid.trim(),
            wifiPassword,
            country_code: countryCode,
        };
        const targetDevice = initialData!;
        const timezone = countries.find((c) => c.code === payload.country_code)?.timezones[0]?.name ?? '';

        bgSaveActiveRef.current = true;
        onCancel();
        onPending?.({
            kind: 'show',
            device: {
                ...targetDevice,
                name: payload.deviceName,
                wifi_ssid: payload.wifiSsid,
                wifi_password: payload.wifiPassword,
                timezone,
            },
        });

        enqueue({
            message: 'Device will be updated',
            undo: true,
            onCommit: async () => {
                try {
                    await sendMessage({
                        action: 'update',
                        device_name: payload.deviceName,
                        wifi_ssid: payload.wifiSsid,
                        wifi_password: payload.wifiPassword,
                    });
                    const device = await AttendanceService.updateDevice(targetDevice.id, {
                        name: payload.deviceName,
                        wifi_ssid: payload.wifiSsid,
                        wifi_password: payload.wifiPassword,
                        timezone,
                    });
                    activeRef.current = false;
                    bgSaveActiveRef.current = false;
                    onSave?.(device);
                } catch (e) {
                    activeRef.current = false;
                    bgSaveActiveRef.current = false;
                    onPending?.({ kind: 'restore', device: targetDevice });
                    onSaveFailure?.(e);
                    enqueue({
                        message: failureMessage(e, 'Failed to connect to device'),
                        immediate: true,
                    });
                    throw e;
                }
            },
            onUndo: () => {
                activeRef.current = false;
                bgSaveActiveRef.current = false;
                onPending?.({ kind: 'restore', device: targetDevice });
            },
            restore: () => onRestoreEdit?.(targetDevice, payload),
        });
    };

    return {
        frozenMode,
        isView,
        paired,
        deviceName,
        setDeviceName,
        serialNumber,
        macAddress,
        wifiSsid,
        setWifiSsid,
        wifiPassword,
        setWifiPassword,
        countryCode,
        setCountryCode,
        countries,
        showPassword,
        setShowPassword,
        initialFormRef,
        fieldErrors,
        clearFieldError,
        handleSave,
    };
}
