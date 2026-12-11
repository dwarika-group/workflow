import { useSubmittedSearch } from 'providers/LayoutProvider/useSubmittedSearch';
import { useEmployeePresenceRegistry } from 'providers/EmployeeProvider/EmployeePresenceProvider';
import dayjs from 'utils/dayjs';
import { matchesSearch, searchKeywords } from 'utils/searchKeywords';
import { compareEmployeesByDepartmentAndName } from 'utils/employeeOrder';
import { useState, useMemo, useRef, useEffect, startTransition } from 'react';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useIdSet } from 'hooks/useIdSet';
import { useAuthContext, useModulePermission, useModuleMode } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useAppBar } from 'providers/LayoutProvider';
import { MIN_BUSY_MS } from 'providers/LayoutProvider/LayoutProvider.model';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import type { Employee, EmployeeFormData } from 'providers/EmployeeProvider';
import { EmployeeService } from 'services/EmployeeService';
import { useContentDialogServerErrors } from 'components';
import { fromFormData, toFormData, matchNewRecordIds } from 'features/employees/utility';
import { readTabId } from 'utils/tabs';
import { TABS } from './EmployeeLayout.model';
import type { DialogTarget } from './EmployeeLayout.types';
import { failureMessage } from 'services/apiClient';

export function useEmployeeLayoutViewModel() {
    const { enqueue } = useToastContext();
    const appBar = useAppBar('EMPLOYEES');
    const { query: draftQuery, onSearch, filters, register } = appBar.search;
    const { setFakeBusy } = appBar;
    const query = useSubmittedSearch(draftQuery, onSearch, setFakeBusy);
    const { navigate, page } = useNavigationContext();
    const {
        employees: items,
        addEmployee,
        removeEmployee,
        patchEmployee,
        applyCreatedEmployee,
        applyUpdatedEmployee,
        subscribeEmployeeUpdated,
    } = useEmployeeContext();
    const { user, updateUser, setPermissions, setPendingPermissions } = useAuthContext();
    const { canWrite, writeLocked } = useModuleMode('EMPLOYEES');
    const { canRead: canReadPerformance } = useModulePermission('PERFORMANCE');
    const { canWrite: canWritePerformance } = useModuleMode('PERFORMANCE');
    const { canRead: canReadAttendance } = useModulePermission('ATTENDANCE');
    const { canWrite: canWriteAttendance } = useModuleMode('ATTENDANCE');
    const scoped = useScopedStorage();
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.employee, TABS[0].id)));
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.employee, id);
    };
    const [dialogTarget, setDialogTarget] = useState<DialogTarget>(null);
    const [employeeForceEnable, setEmployeeForceEnable] = useState(false);
    const [createInitialData, setCreateInitialData] = useState<Partial<EmployeeFormData> | null>(null);
    const [restorePendingFiles, setRestorePendingFiles] = useState<{
        avatarFile?: File;
        recordFiles?: Record<number, File>;
    } | null>(null);
    const pendingServerErrors = useContentDialogServerErrors();

    const pendingAdd = useIdSet();
    const pendingUpdate = useIdSet();
    const pendingDeactivate = useIdSet();
    const pendingReactivate = useIdSet();
    const fetchSeqRef = useRef(0);

    if (page === 'EMPLOYEES') register({ searchEnabled: true, orderToggle: true, hint: 'Search employees…' });

    useEffect(() => {
        if (page === 'EMPLOYEES') setFakeBusy(MIN_BUSY_MS);
    }, [page, setFakeBusy]);

    const presence = useEmployeePresenceRegistry();
    const displayItems = useMemo(() => {
        const normalized = query.trim().toLowerCase();
        const duration =
            normalized.match(
                /\bsince\s+(\d+\s+(?:seconds?|minutes?|hours?|days?|weeks?|fortnights?|months?|years?|decades?))\b/,
            ) ??
            normalized.match(
                /^"?(\d+\s+(?:seconds?|minutes?|hours?|days?|weeks?|fortnights?|months?|years?|decades?))"?$/,
            );
        const durationLabel = duration?.[1]?.replace(/\s+/g, ' ');
        const withoutDuration = duration ? normalized.replace(duration[0], '') : normalized;
        const count = withoutDuration.match(
            /\b(?:permission count|permissions?)\s*[:=]?\s*(\d+)\b|\b(\d+)\s+permissions?\b/,
        );
        const terms = searchKeywords(count ? withoutDuration.replace(count[0], '') : withoutDuration);
        const genderTerms = terms.filter((term) => term === 'male' || term === 'female');
        const keywords = terms.filter((term) => !genderTerms.some((gender) => gender === term));
        const compare = (a: Employee, b: Employee) =>
            compareEmployeesByDepartmentAndName(a, b) * (filters.order === 'OLDEST' ? -1 : 1);
        return items
            .filter((employee) => !!employee.is_deleted === (tab === 'INACTIVE'))
            .filter((employee) => !filters.year || employee.registered_on?.slice(0, 4) === String(filters.year))
            .filter((employee) => {
                const birth = employee.birth_date ? dayjs(employee.birth_date) : null;
                if (count && employee.permissions.length !== Number(count[1] ?? count[2])) return false;
                if (genderTerms.some((term) => employee.gender?.toLowerCase() !== term)) return false;
                const presenceLabel = presence.get(employee.id)?.label ?? 'Offline';
                if (durationLabel && presenceLabel.toLowerCase() !== `offline: since ${durationLabel}`) return false;
                return matchesSearch(
                    keywords,
                    employee.name,
                    employee.email,
                    employee.phone,
                    employee.designation,
                    employee.department,
                    employee.gender,
                    employee.qualification,
                    employee.nationality?.replaceAll('_', ' '),
                    employee.religion?.replaceAll('_', ' '),
                    employee.marital_status,
                    employee.blood_group?.replace('_POS', '+').replace('_NEG', '-'),
                    employee.birth_date,
                    birth?.format('dddd MMMM D YYYY'),
                    birth?.format('M'),
                    birth?.format('DD/MM/YYYY'),
                    employee.registered_on?.slice(0, 4),
                    employee.start_time,
                    `working hours ${employee.working_hours} hours`,
                    `break duration ${employee.break_duration} minutes`,
                    `${employee.permissions.length} permissions`,
                    `permission count ${employee.permissions.length}`,
                    employee.permissions.map(({ module, type }) => `${module} ${type}`),
                    presenceLabel,
                );
            })
            .sort(compare);
    }, [items, tab, query, filters.order, filters.year, presence]);

    const fetchAndOpen = (id: string, mode: 'view' | 'edit', ready: Promise<void>): Promise<void> => {
        const seq = ++fetchSeqRef.current;
        const cached = items.find((e) => e.id === id);
        setEmployeeForceEnable(false);
        pendingServerErrors.clear();
        setRestorePendingFiles(null);
        const hasPendingLocalEdit = pendingAdd.ids.has(id) || pendingUpdate.ids.has(id);
        if (cached && (cached.is_detailed || hasPendingLocalEdit)) {
            return ready.then(() => {
                if (fetchSeqRef.current === seq) setDialogTarget({ mode, item: cached });
            });
        }
        const fetch = EmployeeService.getEmployee(id)
            .then((full) => {
                patchEmployee(id, full);
                return full;
            })
            .catch((error) => {
                if (!cached) enqueue({ message: failureMessage(error, 'Failed to load employee details') });
                return cached ?? null;
            });
        return Promise.all([fetch, ready]).then(([full]) => {
            if (full && fetchSeqRef.current === seq) setDialogTarget({ mode, item: full });
        });
    };

    const editingEmployeeId = dialogTarget?.mode === 'edit' && !employeeForceEnable ? dialogTarget.item.id : null;
    useEffect(() => {
        if (!editingEmployeeId) return;
        return subscribeEmployeeUpdated((updated) => {
            if (updated.id !== editingEmployeeId) return;
            void EmployeeService.getEmployee(editingEmployeeId)
                .then((full) => {
                    patchEmployee(editingEmployeeId, full);
                    setDialogTarget((current) =>
                        current?.mode === 'edit' && current.item.id === editingEmployeeId
                            ? { mode: 'edit', item: full }
                            : current,
                    );
                })
                .catch(() => undefined);
        });
    }, [editingEmployeeId, subscribeEmployeeUpdated, patchEmployee]);

    const clearPendingAdd = pendingAdd.remove;
    const clearPendingUpdate = pendingUpdate.remove;

    const retryFailedUploads = async (
        targetId: string,
        avatarFile: File | undefined,
        recordFiles: Record<number, File> | undefined,
        idMap: Map<number, string>,
        reopen: (failed: { avatarFile?: File; recordFiles?: Record<number, File> }) => void,
    ) => {
        let failedAvatarFile: File | undefined;
        const failedRecordFiles: Record<number, File> = {};
        const tasks: Promise<void>[] = [];

        if (avatarFile) {
            tasks.push(
                EmployeeService.uploadEmployeeAttachment(targetId, 'avatar', avatarFile).then(
                    () => {},
                    (err: Error) => {
                        failedAvatarFile = avatarFile;
                        enqueue({ message: failureMessage(err, 'Failed to upload photo'), immediate: true });
                    },
                ),
            );
        }
        if (recordFiles) {
            Object.entries(recordFiles).forEach(([indexStr, file]) => {
                const recordId = idMap.get(Number(indexStr));
                if (!recordId) return;
                tasks.push(
                    EmployeeService.uploadEmployeeRecordFile(targetId, recordId, file).then(
                        () => {},
                        (err: Error) => {
                            failedRecordFiles[Number(indexStr)] = file;
                            enqueue({ message: failureMessage(err, 'Failed to upload record'), immediate: true });
                        },
                    ),
                );
            });
        }

        await Promise.all(tasks);
        if (failedAvatarFile || Object.keys(failedRecordFiles).length > 0) {
            reopen({
                avatarFile: failedAvatarFile,
                recordFiles: Object.keys(failedRecordFiles).length > 0 ? failedRecordFiles : undefined,
            });
        }
    };

    const handleConfirm = (data: EmployeeFormData, avatarFile?: File, recordFiles?: Record<number, File>) => {
        if (!dialogTarget) return;
        pendingServerErrors.clear();
        const avatarPreviewUrl = avatarFile ? URL.createObjectURL(avatarFile) : undefined;
        const releaseAvatarPreview = () => {
            if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
        };
        if (dialogTarget.mode === 'create') {
            const id = String(Date.now());
            const employee = {
                ...fromFormData(data, id),
                ...(avatarPreviewUrl ? { avatar_url: avatarPreviewUrl } : {}),
            };
            addEmployee(employee);
            pendingAdd.add(employee.id);
            setCreateInitialData(null);
            setDialogTarget(null);
            enqueue({
                message: 'Employee will be created',
                undo: true,
                onCommit: () => {
                    clearPendingAdd(employee.id);
                    return EmployeeService.createEmployee(employee).then(
                        (created) => {
                            applyCreatedEmployee(avatarFile ? { ...created, avatar_url: undefined } : created);
                            const realId = created.id;
                            const idMap = matchNewRecordIds(employee.records ?? [], created.records ?? []);
                            void retryFailedUploads(realId, avatarFile, recordFiles, idMap, (failed) => {
                                if (failed.avatarFile) patchEmployee(realId, { avatar_url: created.avatar_url });
                                setDialogTarget({ mode: 'edit', item: created });
                                setEmployeeForceEnable(true);
                                setRestorePendingFiles(failed);
                            }).finally(releaseAvatarPreview);
                        },
                        (err) => {
                            removeEmployee(employee.id);
                            releaseAvatarPreview();
                            pendingServerErrors.captureFailure(err);
                            enqueue({
                                message: failureMessage(err, 'Failed to create employee'),
                                immediate: true,
                            });
                            throw err;
                        },
                    );
                },
                onUndo: () => {
                    clearPendingAdd(employee.id);
                    removeEmployee(employee.id);
                    releaseAvatarPreview();
                },
                restore: () => {
                    setCreateInitialData(data);
                    setDialogTarget({ mode: 'create' });
                    setRestorePendingFiles({ avatarFile, recordFiles });
                    pendingServerErrors.restore();
                },
            });
        } else if (dialogTarget.mode === 'edit') {
            const targetId = dialogTarget.item.id;
            const employee = {
                ...fromFormData(data, targetId),
                ...(avatarPreviewUrl ? { avatar_url: avatarPreviewUrl } : {}),
            };
            const previousEmployee = dialogTarget.item;
            const isSelfPermissionChange =
                targetId === user?.id &&
                JSON.stringify(employee.permissions) !== JSON.stringify(previousEmployee.permissions);
            const isSelf = targetId === user?.id;
            const showSelf = (shown: typeof employee) =>
                updateUser({
                    name: shown.name,
                    phone: shown.phone,
                    designation: shown.designation ?? '',
                    avatar_url: shown.avatar_url,
                });
            patchEmployee(targetId, { ...employee, is_detailed: false });
            if (isSelf) showSelf(employee);
            pendingUpdate.add(targetId);
            setDialogTarget(null);
            if (isSelfPermissionChange) setPendingPermissions(employee.permissions);
            enqueue({
                message: 'Employee will be updated',
                undo: true,
                onCommit: () => {
                    clearPendingUpdate(targetId);
                    return EmployeeService.updateEmployee(employee).then(
                        (updated) => {
                            applyUpdatedEmployee(avatarFile ? { ...updated, avatar_url: undefined } : updated);
                            const idMap = matchNewRecordIds(employee.records ?? [], updated.records ?? []);
                            void retryFailedUploads(targetId, avatarFile, recordFiles, idMap, (failed) => {
                                if (failed.avatarFile) patchEmployee(targetId, { avatar_url: updated.avatar_url });
                                setDialogTarget({ mode: 'edit', item: updated });
                                setEmployeeForceEnable(true);
                                setRestorePendingFiles(failed);
                            }).finally(releaseAvatarPreview);
                            if (isSelfPermissionChange) {
                                setPermissions(updated.permissions);
                                setPendingPermissions(null);
                            }
                        },
                        (err) => {
                            patchEmployee(targetId, previousEmployee);
                            if (isSelf) showSelf(previousEmployee);
                            releaseAvatarPreview();
                            if (isSelfPermissionChange) setPendingPermissions(null);
                            pendingServerErrors.captureFailure(err);
                            enqueue({
                                message: failureMessage(err, 'Failed to update employee'),
                                immediate: true,
                            });
                            throw err;
                        },
                    );
                },
                onUndo: () => {
                    clearPendingUpdate(targetId);
                    patchEmployee(targetId, previousEmployee);
                    if (isSelf) showSelf(previousEmployee);
                    releaseAvatarPreview();
                    if (isSelfPermissionChange) setPendingPermissions(null);
                },
                restore: () => {
                    setDialogTarget({ mode: 'edit', item: employee });
                    setEmployeeForceEnable(true);
                    setRestorePendingFiles({ avatarFile, recordFiles });
                    pendingServerErrors.restore();
                },
            });
        }
    };

    const handleView = (id: string, ready: Promise<void>) => fetchAndOpen(id, 'view', ready);
    const handleEdit = (id: string, ready: Promise<void>) => fetchAndOpen(id, 'edit', ready);

    const handlePerformance = (id: string) => {
        const emp = items.find((e) => e.id === id);
        if (!emp) return;
        navigate('PERFORMANCE', { performanceEmployee: emp });
    };

    const handleAttendance = (id: string) => {
        const emp = items.find((e) => e.id === id);
        if (!emp) return;
        navigate('ATTENDANCE', { attendanceEmployee: emp });
    };

    const handleDelete = (id: string) => {
        patchEmployee(id, { is_deleted: true });
        pendingDeactivate.add(id);
        enqueue({
            message: 'Employee will be deactivated',
            onCommit: () => {
                pendingDeactivate.remove(id);
                EmployeeService.deleteEmployee({ id }).then(
                    () => {},
                    (err) => {
                        patchEmployee(id, { is_deleted: false });
                        enqueue({ message: failureMessage(err, 'Failed to deactivate employee'), immediate: true });
                    },
                );
            },
            onUndo: () => {
                patchEmployee(id, { is_deleted: false });
                pendingDeactivate.remove(id);
            },
            undo: true,
        });
    };

    const handleRestore = (id: string) => {
        patchEmployee(id, { is_deleted: false });
        pendingReactivate.add(id);
        enqueue({
            message: 'Employee will be reactivated',
            onCommit: () => {
                pendingReactivate.remove(id);
                EmployeeService.restoreEmployee({ id }).then(
                    () => {},
                    (err) => {
                        patchEmployee(id, { is_deleted: true });
                        enqueue({ message: failureMessage(err, 'Failed to reactivate employee'), immediate: true });
                    },
                );
            },
            onUndo: () => {
                patchEmployee(id, { is_deleted: true });
                pendingReactivate.remove(id);
            },
            undo: true,
        });
    };

    const dialogIsOwner = dialogTarget && 'item' in dialogTarget ? (dialogTarget.item.is_owner ?? false) : false;
    const actingIsOwner = user?.is_owner ?? false;

    const initialDialogData = useMemo<Partial<EmployeeFormData> | undefined>(
        () =>
            dialogTarget?.mode === 'create'
                ? (createInitialData ?? undefined)
                : dialogTarget
                  ? toFormData(dialogTarget.item)
                  : undefined,
        [dialogTarget, createInitialData],
    );

    return {
        tab,
        setTab,
        displayItems,
        canWrite,
        writeLocked,
        canReadPerformance,
        canWritePerformance,
        canReadAttendance,
        canWriteAttendance,
        userId: user?.id,
        dialogTarget,
        setDialogTarget,
        employeeForceEnable,
        setEmployeeForceEnable,
        setCreateInitialData,
        restorePendingFiles,
        setRestorePendingFiles,
        dialogIsOwner,
        actingIsOwner,
        initialDialogData,
        pendingServerErrors: pendingServerErrors.serverErrors,
        pendingAddIds: pendingAdd.ids,
        pendingUpdateIds: pendingUpdate.ids,
        pendingDeactivateIds: pendingDeactivate.ids,
        pendingReactivateIds: pendingReactivate.ids,
        handleConfirm,
        handleView,
        handleEdit,
        handlePerformance,
        handleAttendance,
        handleDelete,
        handleRestore,
    };
}
