import { useState, useEffect, useMemo, useRef } from 'react';
import { useDialogSourceSync } from 'components';
import { useToastContext } from 'providers/ToastProvider';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { AttendanceService } from 'features/attendance/shared/service/AttendanceService';
import {
    COUNTRIES,
    pickDefaultCountry,
    findCountryForTimezone,
    deviceFormFromDevice,
    rebaseDeviceForm,
} from './DeviceDialog.model';
import type { DeviceDialogProps, DeviceInitialForm } from './DeviceDialog.types';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import { failureMessage } from 'services/apiClient';

export function useDeviceDialogViewModel({
    isOpen,
    mode,
    initialData,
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

    const [deviceName, setDeviceName] = useState('');
    const [countryCode, setCountryCode] = useState('');

    const countries = COUNTRIES;

    const initialFormRef = useRef<DeviceInitialForm>({ deviceName: '', country_code: '' });

    const deviceForm = useMemo(() => (initialData ? deviceFormFromDevice(initialData) : null), [initialData]);

    useDialogSourceSync({
        isOpen,
        source: deviceForm,
        isDirty: () =>
            !isView &&
            JSON.stringify({ deviceName, country_code: countryCode }) !== JSON.stringify(initialFormRef.current),
        onChange: (incoming, previous) => {
            if (!incoming || !previous) return;
            if (isView) {
                setDeviceName(incoming.deviceName);
                setCountryCode(incoming.country_code);
                return;
            }
            const next = rebaseDeviceForm({ deviceName, country_code: countryCode }, previous, incoming);
            setDeviceName(next.deviceName);
            setCountryCode(next.country_code);
            initialFormRef.current = incoming;
        },
    });

    useEffect(() => {
        if (!isOpen) return;
        setFieldErrors(flattenFieldErrors(serverFieldErrors));
        const restored = frozenMode !== 'view' ? initialCreateData : null;
        if (restored) {
            setDeviceName(restored.deviceName);
            setCountryCode(restored.country_code);
        } else if (initialData) {
            setDeviceName(initialData.name);
            setCountryCode(findCountryForTimezone(initialData.timezone)?.code ?? '');
        } else {
            setDeviceName('');
            setCountryCode('');
        }
        initialFormRef.current = initialData ? deviceFormFromDevice(initialData) : { deviceName: '', country_code: '' };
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
        const payload = { deviceName: deviceName.trim(), country_code: countryCode };
        const timezone = countries.find((c) => c.code === payload.country_code)?.timezones[0]?.name ?? '';

        if (mode === 'create') {
            const tempDevice: AttendanceDevice = {
                id: `temp_device_${Date.now()}`,
                name: payload.deviceName,
                timezone,
                created_at: new Date().toISOString(),
            };
            onCancel();
            onPending?.({ kind: 'show', device: tempDevice });
            enqueue({
                message: 'Device will be created',
                undo: true,
                onCommit: async () => {
                    try {
                        const created = await AttendanceService.createDevice({ name: payload.deviceName, timezone });
                        onSave?.(created, tempDevice.id);
                    } catch (e) {
                        onPending?.({ kind: 'drop', id: tempDevice.id });
                        onSaveFailure?.(e);
                        enqueue({ message: failureMessage(e, 'Failed to create device'), immediate: true });
                        throw e;
                    }
                },
                onUndo: () => onPending?.({ kind: 'drop', id: tempDevice.id }),
                restore: () => onRestore?.(payload),
            });
            return;
        }

        const targetDevice = initialData!;
        onCancel();
        onPending?.({ kind: 'show', device: { ...targetDevice, name: payload.deviceName, timezone } });
        enqueue({
            message: 'Device will be updated',
            undo: true,
            onCommit: async () => {
                try {
                    const device = await AttendanceService.updateDevice(targetDevice.id, {
                        name: payload.deviceName,
                        timezone,
                    });
                    onSave?.(device);
                } catch (e) {
                    onPending?.({ kind: 'restore', device: targetDevice });
                    onSaveFailure?.(e);
                    enqueue({ message: failureMessage(e, 'Failed to update device'), immediate: true });
                    throw e;
                }
            },
            onUndo: () => onPending?.({ kind: 'restore', device: targetDevice }),
            restore: () => onRestoreEdit?.(targetDevice, payload),
        });
    };

    return {
        frozenMode,
        isView,
        deviceName,
        setDeviceName,
        countryCode,
        setCountryCode,
        countries,
        initialFormRef,
        fieldErrors,
        clearFieldError,
        handleSave,
    };
}
