import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { ChangeEvent } from 'react';
import { useContentDialogRows, useDialogSourceSync } from 'components';
import type { UseContentDialogRowsResult } from 'components';
import { ensureBlankRowOnActiveTab } from 'components/Dialog/ContentDialog/ContentDialog.model';
import { useProtectedFile, cacheProtectedBlob, evictProtectedBlob } from 'hooks/useProtectedFile';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { useOptionalAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { usePreviewContext, usePreviewSource } from 'providers/PreviewProvider';
import type { PreviewFile } from 'providers/PreviewProvider';
import { useToastContext } from 'providers/ToastProvider';
import { EmployeeService } from 'services/EmployeeService';
import type { Permission } from 'providers/AuthProvider';
import type {
    AccountEntry,
    AddressEntry,
    RecordEntry,
    EmployeeFormData,
    MemberEntry,
    ServerFieldErrors,
} from 'providers/EmployeeProvider';
import { toFormData } from 'features/employees/utility';
import { readFileIntoMemory } from 'utils/files';
import {
    TABS,
    MODULE_ORDER,
    EMPTY_FORM,
    toDirtyView,
    withoutBlankRows,
    MAX_RECORDS,
    MAX_ACCOUNTS,
    MAX_MEMBERS,
    MAX_ADDRESSES,
    accountIsBlank,
    accountIsComplete,
    accountsIncomplete,
    addressIsBlank,
    addressIsComplete,
    addressesIncomplete,
    memberIsBlank,
    memberIsComplete,
    membersIncomplete,
    avatarUrlToPhotoUrl,
    computeFormErrors,
    recordsIncomplete,
    newAccount,
    newAddress,
    newRecord,
    newMember,
    scrollToFirstError,
    firstErrorTab,
    canShowIdCard,
    parseServerFieldErrors,
    photoPreviewKey,
    recordPreviewKey,
} from './EmployeeDialog.model';
import type { EmployeeDialogProps, TabId } from './EmployeeDialog.types';
import { failureMessage } from 'services/apiClient';
import { useEmployeeIdCard } from './useEmployeeIdCard';

export function useEmployeeDialogViewModel({
    isOpen,
    mode,
    employeeId,
    initialData,
    initialAvatarFile,
    initialRecordFiles,
    is_owner = false,
    actingIsOwner = false,
    serverFieldErrors,
    onConfirm,
}: EmployeeDialogProps) {
    const frozenMode = useFrozenWhileOpen(mode, isOpen);
    const frozenIsOwner = useFrozenWhileOpen(is_owner, isOpen);
    const frozenEmployeeId = useFrozenWhileOpen(employeeId, isOpen);
    const isView = frozenMode === 'view';
    const ownerId = useOptionalAuthContext()?.user?.id ?? null;
    const { enqueue } = useToastContext();
    const { isOpen: isPreviewOpen, open: openPreviewDialog, close: closePreviewDialog } = usePreviewContext();
    const [previewRecordId, setPreviewRecordId] = useState<string | null>(null);
    const [form, setForm] = useState<EmployeeFormData>(EMPTY_FORM);
    const [selectedTab, setActiveTab] = useState<TabId>('general');
    const [idCardForm, setIdCardForm] = useState<EmployeeFormData | null>(null);
    const idCard = useEmployeeIdCard(isOpen ? idCardForm : null, ownerId);
    const showIdCard = canShowIdCard(form);
    const activeTab = selectedTab === 'id-card' && !showIdCard ? 'general' : selectedTab;
    const [errors, setErrors] = useState({
        name: false,
        phone: false,
        gender: false,
        blood_group: false,
        designation: false,
        department: false,
        qualification: false,
        start_time: false,
        working_hours: false,
        break_duration: false,
        email: false,
    });
    const [dupErrors, setDupErrors] = useState<ServerFieldErrors>({});
    const [rowServerErrors, setRowServerErrors] = useState<
        Partial<Record<TabId, Record<number, Record<string, string>>>>
    >({});
    const [checking, setChecking] = useState(false);

    const recordsCountRef = useRef(0);
    const recordsRowsApi = useContentDialogRows<RecordEntry>({
        createRow: newRecord,
        initial: [],
        minRows: 0,
        isRowValid: (d) => d.name.trim().length > 0 && d.number.trim().length > 0,
        canAddOnEnter: recordsCountRef.current < MAX_RECORDS,
    });
    recordsCountRef.current = recordsRowsApi.rows.length;

    const accountsCountRef = useRef(0);
    const accountsRowsApi = useContentDialogRows<AccountEntry>({
        createRow: newAccount,
        initial: [],
        minRows: 0,
        isRowValid: accountIsComplete,
        canAddOnEnter: accountsCountRef.current < MAX_ACCOUNTS,
    });
    accountsCountRef.current = accountsRowsApi.rows.length;

    const membersCountRef = useRef(0);
    const membersRowsApi = useContentDialogRows<MemberEntry>({
        createRow: newMember,
        initial: [],
        minRows: 0,
        isRowValid: memberIsComplete,
        canAddOnEnter: membersCountRef.current < MAX_MEMBERS,
    });
    membersCountRef.current = membersRowsApi.rows.length;

    const addressesCountRef = useRef(0);
    const addressesRowsApi = useContentDialogRows<AddressEntry>({
        createRow: newAddress,
        initial: [],
        minRows: 0,
        isRowValid: addressIsComplete,
        canAddOnEnter: addressesCountRef.current < MAX_ADDRESSES,
    });
    addressesCountRef.current = addressesRowsApi.rows.length;

    const [pendingRecordIndexes, setPendingRecordIndexes] = useState<Set<number>>(new Set());
    const pendingRecordFilesRef = useRef<Record<number, File>>({});

    const reindexPendingRecordFiles = (survivingIndexes: number[]) => {
        const next: Record<number, File> = {};
        const nextPending = new Set<number>();
        survivingIndexes.forEach((oldIndex, newIndex) => {
            const file = pendingRecordFilesRef.current[oldIndex];
            if (file) {
                next[newIndex] = file;
                nextPending.add(newIndex);
            }
        });
        pendingRecordFilesRef.current = next;
        setPendingRecordIndexes(nextPending);
    };

    const previousTabRef = useRef<TabId>('general');
    useEffect(() => {
        if (previousTabRef.current === 'records' && activeTab !== 'records') {
            const survivingIndexes: number[] = [];
            const kept = recordsRowsApi.rows.filter((d, i) => {
                const keep = !!(d.name.trim() || d.number.trim()) || !!pendingRecordFilesRef.current[i];
                if (keep) survivingIndexes.push(i);
                return keep;
            });
            if (kept.length !== recordsRowsApi.rows.length) {
                recordsRowsApi.setRows(kept);
                recordsRowsApi.setRowErrors(kept.map(() => false));
                reindexPendingRecordFiles(survivingIndexes);
            }
        }

        if (previousTabRef.current === 'account' && activeTab !== 'account') {
            const kept = accountsRowsApi.rows.filter((a) => !accountIsBlank(a));
            if (kept.length !== accountsRowsApi.rows.length) {
                accountsRowsApi.setRows(kept);
                accountsRowsApi.setRowErrors(kept.map(() => false));
            }
        }

        if (previousTabRef.current === 'members' && activeTab !== 'members') {
            const kept = membersRowsApi.rows.filter((f) => !memberIsBlank(f));
            if (kept.length !== membersRowsApi.rows.length) {
                membersRowsApi.setRows(kept);
                membersRowsApi.setRowErrors(kept.map(() => false));
            }
        }

        if (previousTabRef.current === 'address' && activeTab !== 'address') {
            const kept = addressesRowsApi.rows.filter((a) => !addressIsBlank(a));
            if (kept.length !== addressesRowsApi.rows.length) {
                addressesRowsApi.setRows(kept);
                addressesRowsApi.setRowErrors(kept.map(() => false));
            }
        }

        previousTabRef.current = activeTab;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab]);

    const handleTabChange = (tab: TabId) => {
        if (tab === 'id-card' && showIdCard) setIdCardForm((snapshot) => snapshot ?? form);
        if (!isView) {
            if (tab === 'records' && recordsRowsApi.rows.length === 0) recordsRowsApi.addRow();
            if (tab === 'account' && accountsRowsApi.rows.length === 0) accountsRowsApi.addRow();
            if (tab === 'members' && membersRowsApi.rows.length === 0) membersRowsApi.addRow();
            if (tab === 'address' && addressesRowsApi.rows.length === 0) addressesRowsApi.addRow();
        }
        setActiveTab(tab);
    };

    const [avatarPreviewLoading, setAvatarPreviewLoading] = useState(false);
    const [avatarCropFile, setAvatarCropFile] = useState<File | null>(null);
    const isNestedDialogOpen = isPreviewOpen || avatarCropFile !== null;
    const [recordUploading, setRecordUploading] = useState<Record<number, boolean>>({});
    const [recordPreviewLoading, setRecordPreviewLoading] = useState<Record<number, boolean>>({});
    const fileInputRef = useRef<HTMLInputElement>(null);
    const recordFileInputRef = useRef<HTMLInputElement>(null);
    const currentRecordIndexRef = useRef<number | null>(null);
    const pendingFileRef = useRef<File | null>(null);
    const [hasPendingFile, setHasPendingFile] = useState(false);
    const previewUrlRef = useRef<string | null>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const scrollPositionRef = useRef(0);
    const initialFormRef = useRef<EmployeeFormData>(EMPTY_FORM);
    const initializedRef = useRef(false);
    const initialDataRef = useRef(initialData);
    const initialAvatarFileRef = useRef(initialAvatarFile);
    const initialRecordFilesRef = useRef(initialRecordFiles);
    const isOpenRef = useRef(isOpen);
    const serverFieldErrorsRef = useRef(serverFieldErrors);
    initialDataRef.current = initialData;
    initialAvatarFileRef.current = initialAvatarFile;
    initialRecordFilesRef.current = initialRecordFiles;
    isOpenRef.current = isOpen;
    serverFieldErrorsRef.current = serverFieldErrors;

    const { subscribeEmployeeUpdated, patchEmployee, getEmployeeById } = useEmployeeContext();

    useEffect(() => {
        if (!isOpen || isNestedDialogOpen) return;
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
    }, [isOpen, isNestedDialogOpen]);

    useEffect(() => {
        if (!isOpen) {
            initializedRef.current = false;
            scrollPositionRef.current = 0;
            setIdCardForm(null);
            setAvatarCropFile(null);
            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }
            pendingFileRef.current = null;
            setHasPendingFile(false);
            setHasPendingFile(false);
            pendingRecordFilesRef.current = {};
            setPendingRecordIndexes(new Set());
            return;
        }
        if (initializedRef.current) return;
        initializedRef.current = true;
        const data = initialDataRef.current ? { ...EMPTY_FORM, ...initialDataRef.current } : EMPTY_FORM;
        initialFormRef.current = data;

        const avatarFile = initialAvatarFileRef.current;
        if (avatarFile) {
            const preview = URL.createObjectURL(avatarFile);
            previewUrlRef.current = preview;
            pendingFileRef.current = avatarFile;
            setHasPendingFile(true);
            setHasPendingFile(true);
            data.avatar_url = preview;
        }
        const recordFiles = initialRecordFilesRef.current;
        if (recordFiles) {
            pendingRecordFilesRef.current = { ...recordFiles };
            setPendingRecordIndexes(new Set(Object.keys(recordFiles).map(Number)));
        }

        setForm(data);
        recordsRowsApi.setRows(data.records);
        recordsRowsApi.setRowErrors(data.records.map(() => false));
        accountsRowsApi.setRows(data.accounts);
        accountsRowsApi.setRowErrors(data.accounts.map(() => false));
        membersRowsApi.setRows(data.members);
        membersRowsApi.setRowErrors(data.members.map(() => false));
        addressesRowsApi.setRows(data.addresses);
        addressesRowsApi.setRowErrors(data.addresses.map(() => false));
        setErrors({
            name: false,
            phone: false,
            gender: false,
            blood_group: false,
            designation: false,
            department: false,
            qualification: false,
            start_time: false,
            working_hours: false,
            break_duration: false,
            email: false,
        });

        const parsed = parseServerFieldErrors(serverFieldErrorsRef.current);
        setActiveTab(parsed.firstTab ?? 'general');
        setDupErrors(parsed.general as ServerFieldErrors);
        setRowServerErrors(parsed.rows);
        if (Object.keys(parsed.general).length > 0) {
            requestAnimationFrame(() => scrollToFirstError({}, parsed.general as ServerFieldErrors));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const syncVersion = useDialogSourceSync({
        isOpen: isOpen && frozenMode === 'edit',
        source: initialData ?? null,
        isDirty: () =>
            hasPendingFile ||
            pendingRecordIndexes.size > 0 ||
            JSON.stringify(
                toDirtyView(
                    withoutBlankRows({
                        ...form,
                        records: recordsRowsApi.rows,
                        accounts: accountsRowsApi.rows,
                        members: membersRowsApi.rows,
                        addresses: addressesRowsApi.rows,
                    }),
                ),
            ) !== JSON.stringify(toDirtyView(initialFormRef.current)),
    });

    const reseedRows = <T>(api: UseContentDialogRowsResult<T>, rows: T[], tab: TabId, createRow: () => T) => {
        const seeded = ensureBlankRowOnActiveTab(rows, activeTab === tab, createRow);
        api.setRows(seeded);
        api.setRowErrors(seeded.map(() => false));
    };

    useEffect(() => {
        if (syncVersion === 0 || !isOpenRef.current) return;
        const data = initialDataRef.current ? { ...EMPTY_FORM, ...initialDataRef.current } : EMPTY_FORM;
        initialFormRef.current = data;
        setForm(data);
        reseedRows(recordsRowsApi, data.records, 'records', newRecord);
        reseedRows(accountsRowsApi, data.accounts, 'account', newAccount);
        reseedRows(membersRowsApi, data.members, 'members', newMember);
        reseedRows(addressesRowsApi, data.addresses, 'address', newAddress);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [syncVersion]);

    useEffect(() => {
        if (!isOpen || !employeeId || frozenMode !== 'view') return;
        return subscribeEmployeeUpdated((emp) => {
            if (emp.id !== employeeId) return;
            setForm((prev) => ({
                ...prev,
                name: emp.name ?? prev.name,
                designation: emp.designation ?? prev.designation,
                department: emp.department ?? prev.department,
                blood_group: (emp.blood_group as EmployeeFormData['blood_group']) ?? prev.blood_group,
                gender: (emp.gender as EmployeeFormData['gender']) ?? prev.gender,
                email: emp.email ?? prev.email,
                start_time: emp.start_time ?? prev.start_time,
                working_hours: emp.working_hours ?? prev.working_hours,
                break_duration: emp.break_duration ?? prev.break_duration,
                permissions: emp.permissions ?? prev.permissions,
                avatar_url: emp.avatar_url !== undefined ? emp.avatar_url : prev.avatar_url,
            }));
            void EmployeeService.getEmployee(employeeId)
                .then((full) => {
                    if (!isOpenRef.current) return;
                    setForm((prev) => ({ ...prev, ...toFormData(full) }));
                })
                .catch(() => {});
        });
    }, [isOpen, employeeId, frozenMode, subscribeEmployeeUpdated]);

    const set = <K extends keyof EmployeeFormData>(field: K, value: EmployeeFormData[K]) =>
        setForm((prev) => ({ ...prev, [field]: value }));

    const clearError = (field: keyof typeof errors) => setErrors((prev) => ({ ...prev, [field]: false }));

    const clearDupError = (field: keyof ServerFieldErrors) =>
        setDupErrors((prev) => {
            const next = { ...prev };
            delete next[field];
            return next;
        });

    const clearRowServerError = (tab: TabId, index: number) =>
        setRowServerErrors((prev) => {
            const tabRows = prev[tab];
            if (!tabRows || !(index in tabRows)) return prev;
            const nextTabRows = { ...tabRows };
            delete nextTabRows[index];
            return { ...prev, [tab]: nextTabRows };
        });

    const handleAvatarChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) {
            enqueue({ message: 'Photo must be 10 MB or smaller.' });
            return;
        }

        scrollPositionRef.current = contentRef.current?.scrollTop ?? 0;
        setAvatarCropFile(file);
    };

    const cancelAvatarCrop = () => setAvatarCropFile(null);

    const confirmAvatarCrop = (file: File) => {
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        const preview = URL.createObjectURL(file);
        previewUrlRef.current = preview;
        set('avatar_url', preview);
        pendingFileRef.current = file;
        setHasPendingFile(true);
        setAvatarCropFile(null);
    };

    const commitRemoveAvatar = () => {
        if (!frozenEmployeeId) {
            set('avatar_url', '');
            initialFormRef.current = { ...initialFormRef.current, avatar_url: '' };
            return;
        }
        const previousUrl = form.avatar_url;
        const previousInitialUrl = initialFormRef.current.avatar_url;
        const previousListUrl = getEmployeeById(frozenEmployeeId)?.avatar_url;
        set('avatar_url', '');
        initialFormRef.current = { ...initialFormRef.current, avatar_url: '' };
        patchEmployee(frozenEmployeeId, { avatar_url: '' });

        enqueue({
            message: 'Photo will be removed',
            undo: true,
            onCommit: () =>
                EmployeeService.removeEmployeeAttachment(frozenEmployeeId, 'avatar')
                    .then(() => evictProtectedBlob(previousUrl, ownerId))
                    .catch((error: unknown) => {
                        set('avatar_url', previousUrl);
                        initialFormRef.current = { ...initialFormRef.current, avatar_url: previousInitialUrl };
                        patchEmployee(frozenEmployeeId, { avatar_url: previousListUrl });
                        enqueue({
                            message: failureMessage(error, 'Failed to remove photo'),
                            immediate: true,
                        });
                    }),
            onUndo: () => {
                set('avatar_url', previousUrl);
                initialFormRef.current = { ...initialFormRef.current, avatar_url: previousInitialUrl };
                patchEmployee(frozenEmployeeId, { avatar_url: previousListUrl });
            },
        });
    };

    const [avatarRemoveTarget, setAvatarRemoveTarget] = useState(false);
    const requestRemoveAvatar = () => setAvatarRemoveTarget(true);
    const cancelRemoveAvatar = () => setAvatarRemoveTarget(false);
    const confirmRemoveAvatar = () => {
        setAvatarRemoveTarget(false);
        commitRemoveAvatar();
    };

    const avatarPreviewFiles = useMemo<PreviewFile[]>(
        () =>
            form.avatar_url
                ? [{ url: avatarUrlToPhotoUrl(form.avatar_url), label: 'Profile photo', type: 'photo' }]
                : [],
        [form.avatar_url],
    );
    const openAvatarPreviewDialog = usePreviewSource(
        frozenEmployeeId ? photoPreviewKey(frozenEmployeeId) : null,
        avatarPreviewFiles,
    );

    const openAvatarPreview = () => {
        if (!form.avatar_url || !frozenEmployeeId || avatarPreviewLoading) return;
        scrollPositionRef.current = contentRef.current?.scrollTop ?? 0;
        setAvatarPreviewLoading(true);
        openAvatarPreviewDialog()
            .catch((error) => enqueue({ message: failureMessage(error, 'Failed to load preview') }))
            .finally(() => setAvatarPreviewLoading(false));
    };

    const handleRecordUpload = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        const index = currentRecordIndexRef.current;
        e.target.value = '';
        if (!file || index === null) return;
        const entry = recordsRowsApi.rows[index];
        if (!entry) return;

        if (!employeeId || !entry.id) {
            void readFileIntoMemory(file)
                .then((copy) => {
                    pendingRecordFilesRef.current[index] = copy;
                    setPendingRecordIndexes((prev) => new Set([...prev, index]));
                })
                .catch(() => enqueue({ message: 'Failed to read file' }));
            return;
        }
        const recordId = entry.id;
        setRecordUploading((prev) => ({ ...prev, [index]: true }));
        EmployeeService.uploadEmployeeRecordFile(employeeId, recordId, file)
            .then((url) => {
                recordsRowsApi.setRows((prev) => prev.map((d) => (d.id === recordId ? { ...d, url } : d)));
                initialFormRef.current = {
                    ...initialFormRef.current,
                    records: initialFormRef.current.records.map((d) => (d.id === recordId ? { ...d, url } : d)),
                };
                cacheProtectedBlob(url, file, ownerId);
            })
            .catch((err: Error) =>
                enqueue({ message: failureMessage(err, 'Failed to upload record'), immediate: true }),
            )
            .finally(() => setRecordUploading((prev) => ({ ...prev, [index]: false })));
    };

    const handleRecordFileDelete = (recordId: string) => {
        const previousUrl = recordsRowsApi.rows.find((d) => d.id === recordId)?.url;
        const previousInitialUrl = initialFormRef.current.records.find((d) => d.id === recordId)?.url;

        recordsRowsApi.setRows((prev) => prev.map((d) => (d.id === recordId ? { ...d, url: undefined } : d)));
        initialFormRef.current = {
            ...initialFormRef.current,
            records: initialFormRef.current.records.map((d) => (d.id === recordId ? { ...d, url: undefined } : d)),
        };

        const restore = () => {
            recordsRowsApi.setRows((prev) => prev.map((d) => (d.id === recordId ? { ...d, url: previousUrl } : d)));
            initialFormRef.current = {
                ...initialFormRef.current,
                records: initialFormRef.current.records.map((d) =>
                    d.id === recordId ? { ...d, url: previousInitialUrl } : d,
                ),
            };
        };

        enqueue({
            message: 'Record will be removed',
            undo: true,
            onCommit: () =>
                EmployeeService.removeEmployeeRecordFile(employeeId!, recordId)
                    .then(() => evictProtectedBlob(previousUrl, ownerId))
                    .catch((error: unknown) => {
                        restore();
                        enqueue({
                            message: failureMessage(error, 'Failed to remove record'),
                            immediate: true,
                        });
                    }),
            onUndo: restore,
        });
    };

    const clearPendingRecordFile = (index: number) => {
        delete pendingRecordFilesRef.current[index];
        setPendingRecordIndexes((prev) => {
            const n = new Set(prev);
            n.delete(index);
            return n;
        });
    };

    const handleRecordRowRemove = (index: number) => {
        const entry = recordsRowsApi.rows[index];
        if (!entry) return;
        const wasLastRow = recordsRowsApi.rows.length === 1;
        recordsRowsApi.removeRow(index);
        if (entry.id) handleRecordFileDelete(entry.id);
        reindexPendingRecordFiles(recordsRowsApi.rows.map((_, i) => i).filter((i) => i !== index));
        if (wasLastRow) recordsRowsApi.addRow();
    };

    const handleAccountRowRemove = (index: number) => {
        const wasLastRow = accountsRowsApi.rows.length === 1;
        accountsRowsApi.removeRow(index);
        if (wasLastRow) accountsRowsApi.addRow();
    };

    const handleMemberRowRemove = (index: number) => {
        const wasLastRow = membersRowsApi.rows.length === 1;
        membersRowsApi.removeRow(index);
        if (wasLastRow) membersRowsApi.addRow();
    };

    const handleAddressRowRemove = (index: number) => {
        const wasLastRow = addressesRowsApi.rows.length === 1;
        addressesRowsApi.removeRow(index);
        if (wasLastRow) addressesRowsApi.addRow();
    };

    const openRecordPicker = (index: number) => {
        currentRecordIndexRef.current = index;
        recordFileInputRef.current?.click();
    };

    const previewRecord = previewRecordId ? recordsRowsApi.rows.find((row) => row.id === previewRecordId) : undefined;
    const previewRecordUrl = previewRecord?.url;
    const previewRecordLabel = previewRecord?.name || 'Record';
    const recordPreviewFiles = useMemo<PreviewFile[]>(
        () => (previewRecordUrl ? [{ url: previewRecordUrl, label: previewRecordLabel, type: 'document' }] : []),
        [previewRecordUrl, previewRecordLabel],
    );
    usePreviewSource(previewRecordId ? recordPreviewKey(previewRecordId) : null, recordPreviewFiles, {
        onRemove: !isView && previewRecordId ? () => handleRecordFileDelete(previewRecordId) : undefined,
    });

    const openRecordPreview = (index: number) => {
        const entry = recordsRowsApi.rows[index];
        if (!entry || recordPreviewLoading[index]) return;
        const label = entry.name || 'Record';

        const pendingFile = pendingRecordFilesRef.current[index];
        if (!entry.url && pendingFile) {
            scrollPositionRef.current = contentRef.current?.scrollTop ?? 0;
            setRecordPreviewLoading((prev) => ({ ...prev, [index]: true }));
            openPreviewDialog({
                files: [{ blob: pendingFile, label, type: 'document' }],
                onRemove: !isView
                    ? () => {
                          clearPendingRecordFile(index);
                          closePreviewDialog();
                      }
                    : undefined,
            })
                .catch((error) => enqueue({ message: failureMessage(error, 'Failed to load preview') }))
                .finally(() => setRecordPreviewLoading((prev) => ({ ...prev, [index]: false })));
            return;
        }

        const url = entry.url;
        if (!url) return;
        scrollPositionRef.current = contentRef.current?.scrollTop ?? 0;
        setRecordPreviewLoading((prev) => ({ ...prev, [index]: true }));
        const recordId = entry.id ?? null;
        setPreviewRecordId(recordId);
        openPreviewDialog(
            {
                files: [{ url, label, type: 'document' }],
                onRemove: !isView && recordId ? () => handleRecordFileDelete(recordId) : undefined,
            },
            recordId ? { key: recordPreviewKey(recordId) } : undefined,
        )
            .catch((error) => enqueue({ message: failureMessage(error, 'Failed to load preview') }))
            .finally(() => setRecordPreviewLoading((prev) => ({ ...prev, [index]: false })));
    };

    const toggleModule = (moduleId: Permission['module']) => {
        const has = form.permissions.some((p) => p.module === moduleId);
        const next = has
            ? form.permissions.filter((p) => p.module !== moduleId)
            : [...form.permissions, { module: moduleId, type: 'READ' as const }];
        set(
            'permissions',
            MODULE_ORDER.filter((m) => next.some((p) => p.module === m)).map((m) => next.find((p) => p.module === m)!),
        );
    };

    const setPermissionType = (moduleId: Permission['module'], type: 'READ' | 'WRITE') => {
        set(
            'permissions',
            form.permissions.map((p) => (p.module === moduleId ? { ...p, type } : p)),
        );
    };

    const handleConfirm = useCallback(async () => {
        const newErrors = computeFormErrors(form);
        if (Object.values(newErrors).some(Boolean)) {
            setErrors(newErrors);
            const tab = firstErrorTab(newErrors, dupErrors);
            if (tab) setActiveTab(tab);
            requestAnimationFrame(() => scrollToFirstError(newErrors, dupErrors));
            return;
        }

        const survivingRecordIndexes: number[] = [];
        const prunedRecords = recordsRowsApi.rows.filter((d, i) => {
            const keep = !!(d.name.trim() || d.number.trim()) || !!pendingRecordFilesRef.current[i];
            if (keep) survivingRecordIndexes.push(i);
            return keep;
        });
        if (prunedRecords.length !== recordsRowsApi.rows.length) {
            recordsRowsApi.setRows(prunedRecords);
            recordsRowsApi.setRowErrors(prunedRecords.map(() => false));
            reindexPendingRecordFiles(survivingRecordIndexes);
        }
        const prunedAccounts = accountsRowsApi.rows.filter((a) => !accountIsBlank(a));
        if (prunedAccounts.length !== accountsRowsApi.rows.length) {
            accountsRowsApi.setRows(prunedAccounts);
            accountsRowsApi.setRowErrors(prunedAccounts.map(() => false));
        }
        const prunedMembers = membersRowsApi.rows.filter((f) => !memberIsBlank(f));
        if (prunedMembers.length !== membersRowsApi.rows.length) {
            membersRowsApi.setRows(prunedMembers);
            membersRowsApi.setRowErrors(prunedMembers.map(() => false));
        }
        const prunedAddresses = addressesRowsApi.rows.filter((a) => !addressIsBlank(a));
        if (prunedAddresses.length !== addressesRowsApi.rows.length) {
            addressesRowsApi.setRows(prunedAddresses);
            addressesRowsApi.setRowErrors(prunedAddresses.map(() => false));
        }

        const recordHasPendingFileButBlank = prunedRecords.some(
            (d, i) => !!pendingRecordFilesRef.current[i] && (!d.name.trim() || !d.number.trim()),
        );
        if (recordsIncomplete(prunedRecords) || recordHasPendingFileButBlank) {
            setActiveTab('records');
            enqueue({ message: 'Fill in all record fields.', immediate: true });
            return;
        }

        if (accountsIncomplete(prunedAccounts)) {
            setActiveTab('account');
            enqueue({ message: 'Fill in all bank fields.', immediate: true });
            return;
        }

        if (membersIncomplete(prunedMembers)) {
            setActiveTab('members');
            enqueue({ message: 'Fill in all family fields.', immediate: true });
            return;
        }

        if (addressesIncomplete(prunedAddresses)) {
            setActiveTab('address');
            enqueue({ message: 'Fill in all address fields.', immediate: true });
            return;
        }

        setChecking(true);
        try {
            const conflicts = await EmployeeService.checkUnique(form, employeeId);
            if (Object.keys(conflicts).length > 0) {
                setDupErrors(conflicts);
                const tab = firstErrorTab({}, conflicts);
                if (tab) setActiveTab(tab);
                requestAnimationFrame(() => scrollToFirstError({}, conflicts));
                return;
            }
        } catch {
            return;
        } finally {
            setChecking(false);
        }

        const pendingRecords =
            Object.keys(pendingRecordFilesRef.current).length > 0 ? { ...pendingRecordFilesRef.current } : undefined;
        onConfirm(
            {
                ...form,
                records: prunedRecords,
                accounts: prunedAccounts,
                members: prunedMembers,
                addresses: prunedAddresses,
            },
            pendingFileRef.current ?? undefined,
            pendingRecords,
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        form,
        recordsRowsApi.rows,
        accountsRowsApi.rows,
        membersRowsApi.rows,
        addressesRowsApi.rows,
        dupErrors,
        employeeId,
        onConfirm,
        enqueue,
    ]);

    const frozenPendingRecordIndexes = useFrozenWhileOpen(pendingRecordIndexes, isOpen);

    const profileAvatarSrc = useProtectedFile(form.avatar_url || undefined);
    const dialogTitle =
        frozenMode === 'create' ? 'Create employee' : frozenMode === 'edit' ? 'Modify employee' : 'Preview employee';

    const liveErrors = useMemo(() => computeFormErrors(form), [form]);
    const isFormValid = !Object.values(liveErrors).some(Boolean) && Object.keys(dupErrors).length === 0;

    const tabHasData: Record<TabId, boolean> = {
        general: true,
        'id-card': showIdCard,
        records: recordsRowsApi.rows.length > 0,
        account: accountsRowsApi.rows.length > 0,
        members: membersRowsApi.rows.length > 0,
        address: addressesRowsApi.rows.length > 0,
    };
    const visibleTabs = TABS.filter(({ id }) => tabHasData[id] || (!isView && id !== 'id-card'));
    const showTabStrip = visibleTabs.length > 1;

    const tabsRef = useRef<HTMLDivElement>(null);
    const [tabsScrollable, setTabsScrollable] = useState(false);

    useEffect(() => {
        const el = tabsRef.current;
        if (!el) return;
        const scroller = el.querySelector('.MuiTabs-scroller');
        if (!scroller) return;
        const measure = () => setTabsScrollable(scroller.scrollWidth > scroller.clientWidth + 1);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(scroller);
        return () => observer.disconnect();
    });

    return {
        frozenMode,
        frozenIsOwner,
        actingIsOwner,
        frozenEmployeeId,
        isView,
        isNestedDialogOpen,
        form,
        idCard,
        set,
        activeTab,
        setActiveTab,
        handleTabChange,
        visibleTabs,
        showTabStrip,
        tabsRef,
        tabsScrollable,
        errors,
        clearError,
        dupErrors,
        clearDupError,
        rowServerErrors,
        clearRowServerError,
        checking,
        avatarPreviewLoading,
        recordUploading,
        recordPreviewLoading,
        pendingRecordIndexes: frozenPendingRecordIndexes,
        recordsRowsApi,
        accountsRowsApi,
        membersRowsApi,
        addressesRowsApi,
        fileInputRef,
        recordFileInputRef,
        pendingFileRef,
        hasPendingFile,
        initialFormRef,
        contentRef,
        handleAvatarChange,
        avatarCropFile,
        cancelAvatarCrop,
        confirmAvatarCrop,
        requestRemoveAvatar,
        avatarRemoveTarget,
        cancelRemoveAvatar,
        confirmRemoveAvatar,
        openAvatarPreview,
        handleRecordUpload,
        handleRecordRowRemove,
        handleAccountRowRemove,
        handleMemberRowRemove,
        handleAddressRowRemove,
        openRecordPicker,
        openRecordPreview,
        toggleModule,
        setPermissionType,
        handleConfirm,
        profileAvatarSrc,
        dialogTitle,
        isFormValid,
    };
}

export type EmployeeDialogViewModel = ReturnType<typeof useEmployeeDialogViewModel>;
