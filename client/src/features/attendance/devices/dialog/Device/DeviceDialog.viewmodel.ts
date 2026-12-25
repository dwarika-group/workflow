import { useState, useEffect, useMemo, useRef } from 'react';
import type { ChangeEvent } from 'react';
import QRCode from 'qrcode';
import { useContentDialogRows, useDialogSourceSync } from 'components';
import { useBindDialogItems } from 'components/Dialog/itemBinding';
import { usePreviewContext, usePreviewSource } from 'providers/PreviewProvider';
import type { PreviewFile } from 'providers/PreviewProvider';
import { deviceScreensaverUrl } from 'utils/attachmentUrl';
import { useToastContext } from 'providers/ToastProvider';
import { AttendanceService, isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import { api, failureMessage } from 'services/apiClient';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useDeviceConnected, useDevicePresence } from 'features/attendance/devices/useDevicePresence';
import { useDeviceVitals } from 'features/attendance/devices/useDeviceVitals';
import { useDeviceLogs } from 'features/attendance/devices/useDeviceLogs';
import type { DeviceRingerMode, DeviceVolumeDirection } from 'features/attendance/devices/deviceVitals';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { readFileIntoMemory } from 'utils/files';
import {
    COUNTRIES,
    pickDefaultTimezone,
    findCountryByName,
    deviceFormFromDevice,
    deviceQrPayload,
    rebaseDeviceForm,
    timezoneLabel,
    newScreensaver,
    screensaverProblems,
    screensaverRowsForSave,
    screensaverRowServerErrors,
    readScreensaverDimensions,
    screensaverPreviewKey,
    DEVICE_DIALOG_TABS,
    DEVICE_STATUS_OPTIONS,
} from './DeviceDialog.model';
import { useDeviceScreensavers } from './useDeviceScreensavers';
import {
    SCREENSAVER_MESSAGES,
    canAddScreensaver,
    screensaverDimensionProblem,
    screensaverFileProblem,
} from '@shared/device-screensavers';
import type {
    DeviceDialogProps,
    DeviceDialogTab,
    DeviceInitialForm,
    DeviceScreensaverEntry,
} from './DeviceDialog.types';
import type { AttendanceDeviceStatus } from 'features/attendance/shared/service/AttendanceService';

const EMPTY_FORM: DeviceInitialForm = {
    deviceName: '',
    status: 'ENABLED',
    country: '',
    timezone: '',
    screensavers: [],
};

const NO_PENDING: number[] = [];

const QR_RETRY_MS = 10_000;

type DeviceQrCode = { deviceId: string; src: string; error: null } | { deviceId: string; src: null; error: string };

const DEVICE_APP_PATH = '/api/v1/attendance/devices/download';

export function useDeviceDialogViewModel({
    isOpen,
    mode,
    initialData,
    initialCreateData,
    initialScreensaverFiles,
    serverFieldErrors,
    onConfirm,
}: DeviceDialogProps) {
    const { enqueue } = useToastContext();
    const { isOpen: isPreviewOpen, open: openPreviewDialog, close: closePreviewDialog } = usePreviewContext();
    const [previewScreensaverId, setPreviewScreensaverId] = useState<string | null>(null);
    const [screensaverPreviewLoading, setScreensaverPreviewLoading] = useState<Record<number, boolean>>({});
    const contentRef = useRef<HTMLDivElement>(null);
    const scrollPositionRef = useRef(0);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [qrCode, setQrCode] = useState<DeviceQrCode | null>(null);
    const [isDownloading, setIsDownloading] = useState(false);
    const [selectedTab, setSelectedTab] = useState<DeviceDialogTab>('general');
    const [ringerError, setRingerError] = useState<string | null>(null);

    const frozenMode = useFrozenWhileOpen(mode, isOpen);
    const isView = frozenMode === 'view';

    const [deviceName, setDeviceName] = useState('');
    const [status, setStatus] = useState<AttendanceDeviceStatus>('ENABLED');
    const [country, setCountry] = useState('');
    const [timezone, setTimezone] = useState('');

    const countryOptions = useMemo(() => COUNTRIES.map((c) => ({ label: c.name, value: c.name })), []);
    const timezoneOptions = useMemo(
        () => (findCountryByName(country)?.timezones ?? []).map((t) => ({ label: timezoneLabel(t), value: t.name })),
        [country],
    );

    const initialFormRef = useRef<DeviceInitialForm>(EMPTY_FORM);

    const screensaverCountRef = useRef(0);
    const screensaverRowsRef = useRef<DeviceScreensaverEntry[]>([]);
    const pendingScreensaverFilesRef = useRef<Record<number, File>>({});
    const screensaverRowsApi = useContentDialogRows<DeviceScreensaverEntry>({
        createRow: newScreensaver,
        initial: [],
        minRows: 0,
        isRowValid: (screensaver) =>
            screensaver.name.trim().length > 0 &&
            (!!screensaver.data ||
                !!pendingScreensaverFilesRef.current[screensaverRowsRef.current.indexOf(screensaver)]),
        canAddOnEnter: canAddScreensaver(screensaverCountRef.current),
    });
    screensaverCountRef.current = screensaverRowsApi.rows.length;
    screensaverRowsRef.current = screensaverRowsApi.rows;

    const [pendingScreensaverIndexes, setPendingScreensaverIndexes] = useState<Set<number>>(new Set());
    const screensaverFileInputRef = useRef<HTMLInputElement>(null);
    const currentScreensaverIndexRef = useRef<number | null>(null);
    const [checkingScreensaverIndexes, setCheckingScreensaverIndexes] = useState<Set<number>>(new Set());
    const pendingScreensaverList = useMemo(
        () => (pendingScreensaverIndexes.size ? [...pendingScreensaverIndexes].sort((a, b) => a - b) : NO_PENDING),
        [pendingScreensaverIndexes],
    );
    const noPendingRef = useRef(NO_PENDING);

    const setPendingScreensaverFiles = (files: Record<number, File>) => {
        pendingScreensaverFilesRef.current = files;
        setPendingScreensaverIndexes(new Set(Object.keys(files).map(Number)));
    };

    const reindexPendingScreensaverFiles = (survivingIndexes: number[]) => {
        const next: Record<number, File> = {};
        survivingIndexes.forEach((oldIndex, newIndex) => {
            const file = pendingScreensaverFilesRef.current[oldIndex];
            if (file) next[newIndex] = file;
        });
        setPendingScreensaverFiles(next);
    };

    const screensaverRowsFor = (screensavers: DeviceScreensaverEntry[], view: boolean) =>
        view || screensavers.length > 0 ? screensavers : [newScreensaver()];

    const { screensavers: liveScreensavers, loading: screensaversLoading } = useDeviceScreensavers(
        isOpen,
        initialData?.id,
    );
    const deviceForm = useMemo(
        () => (initialData ? deviceFormFromDevice(initialData, liveScreensavers) : null),
        [initialData, liveScreensavers],
    );

    const applyForm = (form: DeviceInitialForm, view = isView) => {
        setDeviceName(form.deviceName);
        setStatus(form.status);
        setCountry(form.country);
        setTimezone(form.timezone);
        const rows = screensaverRowsFor(form.screensavers, view);
        screensaverRowsApi.setRows(rows);
        screensaverRowsApi.setRowErrors(rows.map(() => false));
    };

    const currentScreensavers = useMemo(
        () => screensaverRowsApi.rows.filter((screensaver) => screensaver.id || screensaver.name.trim()),
        [screensaverRowsApi.rows],
    );

    useDialogSourceSync({
        isOpen,
        source: deviceForm,
        isDirty: () =>
            !isView &&
            (pendingScreensaverIndexes.size > 0 ||
                JSON.stringify({ deviceName, status, country, timezone, screensavers: currentScreensavers }) !==
                    JSON.stringify(initialFormRef.current)),
        onChange: (incoming, previous) => {
            if (!incoming || !previous) return;
            if (isView) {
                applyForm(incoming);
                return;
            }
            const draft = { deviceName, status, country, timezone, screensavers: currentScreensavers };
            const rebased = rebaseDeviceForm(draft, previous, incoming);
            if (rebased.screensavers !== draft.screensavers) {
                const moved: Record<number, File> = {};
                Object.entries(pendingScreensaverFilesRef.current).forEach(([index, file]) => {
                    const id = screensaverRowsApi.rows[Number(index)]?.id;
                    const target = id ? rebased.screensavers.findIndex((screensaver) => screensaver.id === id) : -1;
                    if (target >= 0) moved[target] = file;
                });
                setPendingScreensaverFiles(moved);
            }
            applyForm(rebased);
            initialFormRef.current = incoming;
        },
    });

    useEffect(() => {
        if (!isOpen) return;
        setFieldErrors(flattenFieldErrors(serverFieldErrors));
        const view = frozenMode === 'view';
        const restored = !view ? initialCreateData : null;
        if (restored) applyForm(restored, view);
        else if (initialData) applyForm(deviceFormFromDevice(initialData, liveScreensavers), view);
        else applyForm(EMPTY_FORM, view);
        setPendingScreensaverFiles(!view && initialScreensaverFiles ? { ...initialScreensaverFiles } : {});
        setCheckingScreensaverIndexes(new Set());
        initialFormRef.current = initialData ? deviceFormFromDevice(initialData, liveScreensavers) : EMPTY_FORM;
        setQrCode(null);
        setSelectedTab('general');
        resetVitalsFailure();
        resetLogsFailure();
        setRingerError(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen || isPreviewOpen) return;
        let raf2 = 0;
        const raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => {
                if (contentRef.current) contentRef.current.scrollTop = scrollPositionRef.current;
            });
        });
        return () => {
            cancelAnimationFrame(raf1);
            cancelAnimationFrame(raf2);
        };
    }, [isOpen, isPreviewOpen]);

    const qrDeviceId = isView && initialData && !isTempDeviceId(initialData.id) ? initialData.id : null;
    const presence = useDevicePresence(qrDeviceId ?? '', initialData?.activity);
    const deviceConnected = useDeviceConnected(qrDeviceId ?? '', initialData?.activity);
    const vitalsDeviceId = isOpen && qrDeviceId && presence.status !== 'offline' ? qrDeviceId : null;
    const {
        vitals,
        failed: vitalsFailed,
        changingVolume,
        changeVolume,
        changingRinger,
        changeRinger,
        resetFailure: resetVitalsFailure,
    } = useDeviceVitals(vitalsDeviceId, selectedTab === 'vitals', deviceConnected);
    const {
        lines: logLines,
        failed: logsFailed,
        resetFailure: resetLogsFailure,
    } = useDeviceLogs(vitalsDeviceId, selectedTab === 'logcat', deviceConnected);
    const isDeviceDisabled = initialData?.status === 'DISABLED';
    const pairingDeviceId = isOpen && !isDeviceDisabled ? qrDeviceId : null;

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
    const showQrCode = qrDeviceId !== null && !isDeviceDisabled;
    const showVitals = vitalsDeviceId !== null && !vitalsFailed;
    const visibleTabs = DEVICE_DIALOG_TABS.filter(
        ({ id }) =>
            (id !== 'pairing' || showQrCode) && (id !== 'vitals' || showVitals) && (id !== 'logcat' || showVitals),
    );
    const activeTab = useFrozenWhileOpen(
        visibleTabs.some(({ id }) => id === selectedTab) ? selectedTab : 'general',
        isOpen,
    );
    const { employees } = useEmployeeContext();
    const vitalsFaces = useMemo(() => {
        if (!vitals?.faces.length) return [];
        const byId = new Map(employees.map((employee) => [employee.id, employee]));
        return vitals.faces.flatMap((id) => {
            const employee = byId.get(id);
            return employee ? [employee] : [];
        });
    }, [vitals, employees]);

    const handleVolume = async (direction: DeviceVolumeDirection) => {
        if (!(await changeVolume(direction))) enqueue({ message: 'Failed to change the volume', immediate: true });
    };

    const handleRinger = async (mode: DeviceRingerMode) => {
        setRingerError(null);
        if (!(await changeRinger(mode))) setRingerError('Failed to change the sound.');
    };

    const handleDownloadApp = async () => {
        if (isDownloading) return;
        setIsDownloading(true);
        enqueue({ message: 'Device app will be downloaded', immediate: true });
        const file = await api.file(DEVICE_APP_PATH).finally(() => setIsDownloading(false));
        if (!file) {
            enqueue({ message: 'Failed to download the device app', immediate: true });
            return;
        }
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${Date.now()}.apk`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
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

    const serverScreensaverErrors = useMemo(() => screensaverRowServerErrors(fieldErrors), [fieldErrors]);

    const clearScreensaverServerError = (index: number) => {
        const prefix = `screensavers.${index}.`;
        setFieldErrors((prev) => {
            const keys = Object.keys(prev).filter((key) => key.startsWith(prefix));
            if (!keys.length) return prev;
            const next = { ...prev };
            keys.forEach((key) => delete next[key]);
            return next;
        });
    };

    const markChecking = (index: number, checking: boolean) =>
        setCheckingScreensaverIndexes((prev) => {
            const next = new Set(prev);
            if (checking) next.add(index);
            else next.delete(index);
            return next;
        });

    const openScreensaverPicker = (index: number) => {
        currentScreensaverIndexRef.current = index;
        screensaverFileInputRef.current?.click();
    };

    const handleScreensaverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        const index = currentScreensaverIndexRef.current;
        e.target.value = '';
        if (!file || index === null || !screensaverRowsApi.rows[index]) return;
        const sizeProblem = screensaverFileProblem(file);
        if (sizeProblem) {
            enqueue({ message: sizeProblem, immediate: true });
            return;
        }
        markChecking(index, true);
        try {
            const { width, height } = await readScreensaverDimensions(file);
            const problem = screensaverDimensionProblem(width, height);
            if (problem) {
                enqueue({ message: problem, immediate: true });
                return;
            }
            const copy = await readFileIntoMemory(file);
            pendingScreensaverFilesRef.current = { ...pendingScreensaverFilesRef.current, [index]: copy };
            setPendingScreensaverIndexes((prev) => new Set([...prev, index]));
            clearScreensaverRowError(index);
        } catch {
            enqueue({ message: SCREENSAVER_MESSAGES.unreadable, immediate: true });
        } finally {
            markChecking(index, false);
        }
    };

    const clearScreensaverRowError = (index: number) => {
        if (screensaverRowsApi.rowErrors[index])
            screensaverRowsApi.setRowErrors((prev) => prev.map((error, i) => (i === index ? false : error)));
    };

    const handleScreensaverRowRemove = (index: number) => {
        const entry = screensaverRowsApi.rows[index];
        if (!entry) return;
        const wasLastRow = screensaverRowsApi.rows.length === 1;
        screensaverRowsApi.removeRow(index);
        reindexPendingScreensaverFiles(screensaverRowsApi.rows.map((_, i) => i).filter((i) => i !== index));
        clearScreensaverServerError(index);
        if (wasLastRow) screensaverRowsApi.addRow();
    };

    const handleScreensaverRowChange = (index: number, next: DeviceScreensaverEntry) => {
        screensaverRowsApi.setRowAt(index, next);
        clearScreensaverRowError(index);
        clearScreensaverServerError(index);
    };

    const clearPendingScreensaverFile = (index: number) => {
        const next = { ...pendingScreensaverFilesRef.current };
        delete next[index];
        setPendingScreensaverFiles(next);
    };

    const deviceId = initialData?.id;
    const bindScreensaver = useBindDialogItems(
        isOpen ? screensaverRowsApi.rows.flatMap(({ id }) => (id ? [id] : [])) : [],
    );
    const previewScreensaver = previewScreensaverId
        ? screensaverRowsApi.rows.find((row) => row.id === previewScreensaverId)
        : undefined;
    const previewScreensaverUrl =
        deviceId && previewScreensaver?.data ? deviceScreensaverUrl(deviceId, previewScreensaver.data) : undefined;
    const previewScreensaverLabel = previewScreensaver?.name || 'Screensaver';
    const screensaverPreviewFiles = useMemo<PreviewFile[]>(
        () =>
            previewScreensaverUrl
                ? [{ url: previewScreensaverUrl, label: previewScreensaverLabel, type: 'video' }]
                : [],
        [previewScreensaverUrl, previewScreensaverLabel],
    );
    const screensaverItemBinding = useMemo(
        () => (previewScreensaverId ? bindScreensaver(previewScreensaverId) : undefined),
        [bindScreensaver, previewScreensaverId],
    );
    const removeScreensaverRowById = (screensaverId: string) => {
        const index = screensaverRowsApi.rows.findIndex((row) => row.id === screensaverId);
        if (index >= 0) handleScreensaverRowRemove(index);
        closePreviewDialog();
    };
    usePreviewSource(
        previewScreensaverId ? screensaverPreviewKey(previewScreensaverId) : null,
        screensaverPreviewFiles,
        {
            itemBinding: screensaverItemBinding,
            onRemove:
                !isView && previewScreensaverId ? () => removeScreensaverRowById(previewScreensaverId) : undefined,
        },
    );

    const openScreensaverPreview = (index: number) => {
        const entry = screensaverRowsApi.rows[index];
        if (!entry || screensaverPreviewLoading[index]) return;
        const label = entry.name || 'Screensaver';

        const pendingFile = pendingScreensaverFilesRef.current[index];
        if (pendingFile) {
            scrollPositionRef.current = contentRef.current?.scrollTop ?? 0;
            setScreensaverPreviewLoading((prev) => ({ ...prev, [index]: true }));
            openPreviewDialog({
                files: [{ blob: pendingFile, label, type: 'video' }],
                itemBinding: entry.id ? bindScreensaver(entry.id) : undefined,
                onRemove: !isView
                    ? () => {
                          clearPendingScreensaverFile(index);
                          closePreviewDialog();
                      }
                    : undefined,
            })
                .catch((error) => enqueue({ message: failureMessage(error, 'Failed to load preview') }))
                .finally(() => setScreensaverPreviewLoading((prev) => ({ ...prev, [index]: false })));
            return;
        }

        if (!deviceId || !entry.data) return;
        const url = deviceScreensaverUrl(deviceId, entry.data);
        scrollPositionRef.current = contentRef.current?.scrollTop ?? 0;
        setScreensaverPreviewLoading((prev) => ({ ...prev, [index]: true }));
        const screensaverId = entry.id ?? null;
        setPreviewScreensaverId(screensaverId);
        openPreviewDialog(
            {
                files: [{ url, label, type: 'video' }],
                itemBinding: screensaverId ? bindScreensaver(screensaverId) : undefined,
                onRemove: !isView && screensaverId ? () => removeScreensaverRowById(screensaverId) : undefined,
            },
            screensaverId ? { key: screensaverPreviewKey(screensaverId) } : undefined,
        )
            .catch((error) => enqueue({ message: failureMessage(error, 'Failed to load preview') }))
            .finally(() => setScreensaverPreviewLoading((prev) => ({ ...prev, [index]: false })));
    };

    const screensaverRowProblemsNow = useMemo(
        () => screensaverProblems(screensaverRowsApi.rows, pendingScreensaverIndexes),
        [screensaverRowsApi.rows, pendingScreensaverIndexes],
    );
    const screensaversComplete = !screensaverRowProblemsNow.some(({ name, file }) => name || file);

    const handleSave = () => {
        if (screensaversLoading) return;
        const incomplete = screensaverRowProblemsNow.map(({ name, file }) => name || file);
        if (incomplete.some(Boolean)) {
            screensaverRowsApi.setRowErrors(incomplete);
            return;
        }
        const keptIndexes = screensaverRowsForSave(screensaverRowsApi.rows, pendingScreensaverIndexes);
        const screensavers = keptIndexes.map((index) => {
            const { id, name, data } = screensaverRowsApi.rows[index]!;
            return { ...(id ? { id } : {}), name: name.trim(), ...(data ? { data } : {}) };
        });
        const screensaverFiles: Record<number, File> = {};
        keptIndexes.forEach((oldIndex, newIndex) => {
            const file = pendingScreensaverFilesRef.current[oldIndex];
            if (file) screensaverFiles[newIndex] = file;
        });
        const form = { deviceName: deviceName.trim(), status, country, timezone, screensavers };
        onConfirm?.({
            form,
            previousScreensavers: initialFormRef.current.screensavers,
            data: { name: form.deviceName, timezone: form.timezone, status: form.status },
            screensaverFiles: Object.keys(screensaverFiles).length ? screensaverFiles : undefined,
        });
    };

    return {
        screensaversLoading,
        contentRef,
        isPreviewOpen,
        frozenMode,
        isView,
        deviceName,
        setDeviceName,
        status,
        setStatus,
        statusOptions: DEVICE_STATUS_OPTIONS,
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
        screensaverRowsApi,
        currentScreensavers,
        screensaversComplete,
        screensaverFileInputRef,
        pendingScreensaverIndexes,
        pendingScreensaverList,
        noPendingRef,
        checkingScreensaverIndexes,
        serverScreensaverErrors,
        screensaverRowProblemsNow,
        screensaverPreviewLoading,
        openScreensaverPreview,
        openScreensaverPicker,
        handleScreensaverUpload,
        handleScreensaverRowRemove,
        handleScreensaverRowChange,
        visibleTabs,
        activeTab,
        handleTabChange: setSelectedTab,
        vitals,
        vitalsFaces,
        logLines,
        logsFailed,
        changingVolume,
        handleVolume,
        changingRinger,
        ringerError,
        handleRinger,
        qrCodeSrc,
        qrCodeError,
        handleDownloadApp,
        isDownloading,
    };
}
