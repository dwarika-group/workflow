import { useState, useEffect, useMemo, useRef } from 'react';
import QRCode from 'qrcode';
import deviceAppUrl from 'features/attendance/devices/assets/device.apk?url&no-inline';
import { useDialogSourceSync } from 'components';
import { AttendanceService, isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import { failureMessage } from 'services/apiClient';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { flattenFieldErrors } from 'utils/fieldErrors';
import {
    COUNTRIES,
    pickDefaultTimezone,
    findCountryByName,
    deviceFormFromDevice,
    deviceQrPayload,
    rebaseDeviceForm,
    timezoneLabel,
} from './DeviceDialog.model';
import type { DeviceDialogProps, DeviceInitialForm } from './DeviceDialog.types';

const EMPTY_FORM: DeviceInitialForm = { deviceName: '', country: '', timezone: '' };

const QR_RETRY_MS = 10_000;

type DeviceQrCode = { deviceId: string; src: string; error: null } | { deviceId: string; src: null; error: string };

export function useDeviceDialogViewModel({
    isOpen,
    mode,
    initialData,
    initialCreateData,
    serverFieldErrors,
    onConfirm,
}: DeviceDialogProps) {
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [qrCode, setQrCode] = useState<DeviceQrCode | null>(null);

    const frozenMode = useFrozenWhileOpen(mode, isOpen);
    const isView = frozenMode === 'view';

    const [deviceName, setDeviceName] = useState('');
    const [country, setCountry] = useState('');
    const [timezone, setTimezone] = useState('');

    const countryOptions = useMemo(() => COUNTRIES.map((c) => ({ label: c.name, value: c.name })), []);
    const timezoneOptions = useMemo(
        () => (findCountryByName(country)?.timezones ?? []).map((t) => ({ label: timezoneLabel(t), value: t.name })),
        [country],
    );

    const initialFormRef = useRef<DeviceInitialForm>(EMPTY_FORM);

    const deviceForm = useMemo(() => (initialData ? deviceFormFromDevice(initialData) : null), [initialData]);

    const applyForm = (form: DeviceInitialForm) => {
        setDeviceName(form.deviceName);
        setCountry(form.country);
        setTimezone(form.timezone);
    };

    useDialogSourceSync({
        isOpen,
        source: deviceForm,
        isDirty: () =>
            !isView && JSON.stringify({ deviceName, country, timezone }) !== JSON.stringify(initialFormRef.current),
        onChange: (incoming, previous) => {
            if (!incoming || !previous) return;
            if (isView) {
                applyForm(incoming);
                return;
            }
            applyForm(rebaseDeviceForm({ deviceName, country, timezone }, previous, incoming));
            initialFormRef.current = incoming;
        },
    });

    useEffect(() => {
        if (!isOpen) return;
        setFieldErrors(flattenFieldErrors(serverFieldErrors));
        const restored = frozenMode !== 'view' ? initialCreateData : null;
        if (restored) applyForm(restored);
        else if (initialData) applyForm(deviceFormFromDevice(initialData));
        else applyForm(EMPTY_FORM);
        initialFormRef.current = initialData ? deviceFormFromDevice(initialData) : EMPTY_FORM;
        setQrCode(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const qrDeviceId = isView && initialData && !isTempDeviceId(initialData.id) ? initialData.id : null;
    const pairingDeviceId = isOpen ? qrDeviceId : null;

    useEffect(() => {
        if (!pairingDeviceId) return;
        let active = true;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const schedule = (delay: number) => {
            timer = setTimeout(() => void refresh(), Math.max(delay, 0));
        };
        const refresh = async () => {
            try {
                const { code, expires_at } = await AttendanceService.pairDevice(pairingDeviceId);
                if (!active) return;
                const svg = await QRCode.toString(deviceQrPayload(pairingDeviceId, code), {
                    type: 'svg',
                    margin: 1,
                    errorCorrectionLevel: 'M',
                });
                if (!active) return;
                setQrCode({
                    deviceId: pairingDeviceId,
                    src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
                    error: null,
                });
                schedule(expires_at * 1000 - Date.now());
            } catch (error) {
                if (!active) return;
                setQrCode({
                    deviceId: pairingDeviceId,
                    src: null,
                    error: failureMessage(error, 'Failed to create pairing code'),
                });
                schedule(QR_RETRY_MS);
            }
        };
        void refresh();
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [pairingDeviceId]);

    const shownQrCode = qrCode && qrCode.deviceId === qrDeviceId ? qrCode : null;
    const qrCodeSrc = shownQrCode?.src ?? null;
    const qrCodeError = shownQrCode?.error ?? null;
    const showQrCode = qrDeviceId !== null;

    const [limitReached, setLimitReached] = useState(false);
    const limitCheckRef = useRef(0);

    useEffect(() => {
        if (!isOpen || frozenMode !== 'create') {
            setLimitReached(false);
            return;
        }
        const requestId = ++limitCheckRef.current;
        AttendanceService.checkDeviceLimit()
            .then((limitReached) => {
                if (limitCheckRef.current === requestId) setLimitReached(limitReached);
            })
            .catch(() => {
                if (limitCheckRef.current === requestId) setLimitReached(false);
            });
    }, [isOpen, frozenMode]);

    const handleDownloadApp = () => {
        const link = document.createElement('a');
        link.href = deviceAppUrl;
        link.download = `${Date.now()}.apk`;
        link.click();
    };

    const clearFieldError = (field: string) =>
        setFieldErrors((prev) => {
            if (!(field in prev)) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });

    const handleCountryChange = (next: string) => {
        setCountry(next);
        setTimezone(pickDefaultTimezone(findCountryByName(next)));
        clearFieldError('timezone');
    };

    const handleTimezoneChange = (next: string) => {
        setTimezone(next);
        clearFieldError('timezone');
    };

    const handleSave = () => {
        if (limitReached) return;
        const form = { deviceName: deviceName.trim(), country, timezone };
        onConfirm?.({ form, data: { name: form.deviceName, timezone: form.timezone } });
    };

    return {
        frozenMode,
        isView,
        deviceName,
        setDeviceName,
        country,
        timezone,
        countryOptions,
        timezoneOptions,
        handleCountryChange,
        handleTimezoneChange,
        initialFormRef,
        fieldErrors,
        clearFieldError,
        handleSave,
        showQrCode,
        qrCodeSrc,
        qrCodeError,
        limitReached,
        handleDownloadApp,
    };
}
