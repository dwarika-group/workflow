import { useSubmittedSearch } from 'providers/LayoutProvider/useSubmittedSearch';
import { useEmployeePresenceRegistry } from 'providers/EmployeeProvider/EmployeePresenceProvider';
import dayjs from 'utils/dayjs';
import { exactSearchField, matchesSearchFields, searchKeywords } from 'utils/searchKeywords';
import { compareEmployeesByDepartmentAndName } from 'utils/employeeOrder';
import { useState, useMemo, useRef, useEffect, startTransition } from 'react';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useIdSet } from 'hooks/useIdSet';
import { useAuthContext, useModulePermission, useModuleMode } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { EMPLOYEES_STORE } from 'providers/EmployeeProvider/EmployeeProvider.cache';
import { useAppBar, useNameFilters } from 'providers/LayoutProvider';
import { MIN_BUSY_MS } from 'providers/LayoutProvider/LayoutProvider.model';
import { enqueueUndoable, useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import type { Employee, EmployeeFormData } from 'providers/EmployeeProvider';
import { EmployeeService } from 'services/EmployeeService';
import { serverFieldErrorsOf, useDialog } from 'components';
import { fromFormData, toFormData, matchSavedRecordIds } from 'features/employees/utility';
import { readTabId } from 'utils/tabs';
import { TABS } from './EmployeeLayout.model';
import type { EmployeeDialogInstance } from './EmployeeLayout.types';
import { failureMessage } from 'services/apiClient';

export function useEmployeeLayoutViewModel() {
    const { enqueue } = useToastContext();
    const appBar = useAppBar('EMPLOYEES');
    const { query: draftQuery, onSearch, filters: searchFilters, register } = appBar.search;
    const filters = useNameFilters(searchFilters);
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
    const employeeDialog = useDialog<EmployeeDialogInstance>();

    const pendingAdd = useIdSet();
    const pendingUpdate = useIdSet();
    const pendingDeactivate = useIdSet();
    const pendingReactivate = useIdSet();
    const fetchSeqRef = useRef(0);

    if (page === 'EMPLOYEES')
        register({ searchEnabled: true, orderToggle: true, alphabeticalSort: true, hint: 'Search employees…' });

    useEffect(() => {
        if (page === 'EMPLOYEES') setFakeBusy(MIN_BUSY_MS);
    }, [page, setFakeBusy]);

    const presence = useEmployeePresenceRegistry();
    const displayItems = useMemo(() => {
        const terms = searchKeywords(query);
        const compare = (a: Employee, b: Employee) =>
            compareEmployeesByDepartmentAndName(a, b) * (filters.order === 'DSC' ? -1 : 1);
        return items
            .filter((employee) => !!employee.is_deleted === (tab === 'INACTIVE'))
            .filter((employee) => {
                if (!query.trim()) return true;
                const birth = employee.birth_date ? dayjs(employee.birth_date) : null;
                const presenceLabel = presence.get(employee.id)?.label ?? 'Offline';
                return matchesSearchFields(terms, [
                    employee.name,
                    employee.email,
                    employee.phone,
                    employee.designation,
                    employee.department,
                    employee.gender && exactSearchField(employee.gender),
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
                ]);
            })
            .sort(compare);
    }, [items, tab, query, filters.order, presence]);
    const paginationResetKey = JSON.stringify([tab, query, filters.order]);

    const fetchAndOpen = (id: string, mode: 'view' | 'edit', ready: Promise<void>): Promise<void> => {
        const seq = ++fetchSeqRef.current;
        const cached = items.find((e) => e.id === id);
        const hasPendingLocalEdit = pendingAdd.ids.has(id) || pendingUpdate.ids.has(id);
        if (cached && (cached.is_detailed || hasPendingLocalEdit)) {
            return ready.then(() => {
                if (fetchSeqRef.current === seq) employeeDialog.open({ mode, item: cached, forceEnable: false });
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
            if (full && fetchSeqRef.current === seq) employeeDialog.open({ mode, item: full, forceEnable: false });
        });
    };

    const liveEmployeeIds = useMemo(
        () =>
            [
                ...new Set(
                    employeeDialog.instances
                        .filter(({ isOpen, data }) => isOpen && data.mode !== 'create' && !data.forceEnable)
                        .map(({ data }) => data.item?.id)
                        .filter((id): id is string => !!id),
                ),
            ].join(','),
        [employeeDialog.instances],
    );
    useEffect(() => {
        if (!liveEmployeeIds) return;
        const ids = new Set(liveEmployeeIds.split(','));
        return subscribeEmployeeUpdated((updated) => {
            if (!ids.has(updated.id)) return;
            void EmployeeService.getEmployee(updated.id)
                .then((full) => {
                    patchEmployee(updated.id, full);
                    employeeDialog.update((instance) =>
                        instance.mode !== 'create' && !instance.forceEnable && instance.item?.id === updated.id
                            ? { ...instance, item: full }
                            : instance,
                    );
                })
                .catch(() => undefined);
        });
    }, [liveEmployeeIds, subscribeEmployeeUpdated, patchEmployee, employeeDialog]);

    const clearPendingAdd = pendingAdd.remove;
    const clearPendingUpdate = pendingUpdate.remove;

    const retryFailedUploads = async (
        targetId: string,
        saved: Employee,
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
                EmployeeService.uploadEmployeePhoto(targetId, avatarFile, saved.avatar_url).then(
                    (uploaded) => {
                        if (uploaded === null) removeEmployee(targetId);
                    },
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
                    EmployeeService.uploadEmployeeRecordFile(
                        targetId,
                        recordId,
                        file,
                        saved.records?.find((record) => record.id === recordId)?.url,
                    ).then(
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

    const handleConfirm = (
        dialogTarget: EmployeeDialogInstance,
        close: () => void,
        data: EmployeeFormData,
        avatarFile?: File,
        recordFiles?: Record<number, File>,
    ) => {
        const avatarPreviewUrl = avatarFile ? URL.createObjectURL(avatarFile) : undefined;
        const releaseAvatarPreview = () => {
            if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
        };
        if (dialogTarget.mode === 'create') {
            const id = `temp_${Date.now()}`;
            const employee = {
                ...fromFormData(data, id),
                ...(avatarPreviewUrl ? { avatar_url: avatarPreviewUrl } : {}),
            };
            addEmployee(employee);
            pendingAdd.add(employee.id);
            close();
            enqueueUndoable(enqueue, {
                message: 'Employee will be created',
                failure: 'Failed to create employee',
                commit: () =>
                    EmployeeService.createEmployee(
                        employee,
                        employee.id,
                        !avatarFile && !Object.keys(recordFiles ?? {}).length,
                    ),
                onSuccess: (created) => {
                    if (created === undefined) return;
                    if (created === null) {
                        removeEmployee(employee.id);
                        releaseAvatarPreview();
                        return;
                    }
                    applyCreatedEmployee(avatarFile ? { ...created, avatar_url: undefined } : created);
                    removeEmployee(employee.id);
                    const realId = created.id;
                    const idMap = matchSavedRecordIds(employee.records ?? [], created.records ?? []);
                    void retryFailedUploads(realId, created, avatarFile, recordFiles, idMap, (failed) => {
                        if (failed.avatarFile) patchEmployee(realId, { avatar_url: created.avatar_url });
                        employeeDialog.open({ mode: 'edit', item: created, forceEnable: true, pendingFiles: failed });
                    }).finally(releaseAvatarPreview);
                },
                revert: () => {
                    removeEmployee(employee.id);
                    releaseAvatarPreview();
                },
                pending: [{ employeeId: user?.id, store: EMPLOYEES_STORE, ids: [employee.id] }],
                settle: () => clearPendingAdd(employee.id),
                reopen: (error) =>
                    employeeDialog.open({
                        mode: 'create',
                        createData: data,
                        forceEnable: false,
                        pendingFiles: { avatarFile, recordFiles },
                        serverErrors: serverFieldErrorsOf(error),
                    }),
            });
        } else if (dialogTarget.mode === 'edit' && dialogTarget.item) {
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
            close();
            if (isSelfPermissionChange) setPendingPermissions(employee.permissions);
            enqueueUndoable(enqueue, {
                message: 'Employee will be updated',
                failure: 'Failed to update employee',
                commit: () => EmployeeService.updateEmployee(employee),
                onSuccess: (updated) => {
                    if (updated === undefined) return;
                    if (updated === null) {
                        removeEmployee(targetId);
                        releaseAvatarPreview();
                        return;
                    }
                    applyUpdatedEmployee(avatarFile ? { ...updated, avatar_url: undefined } : updated);
                    const idMap = matchSavedRecordIds(employee.records ?? [], updated.records ?? []);
                    void retryFailedUploads(targetId, updated, avatarFile, recordFiles, idMap, (failed) => {
                        if (failed.avatarFile) patchEmployee(targetId, { avatar_url: updated.avatar_url });
                        employeeDialog.open({ mode: 'edit', item: updated, forceEnable: true, pendingFiles: failed });
                    }).finally(releaseAvatarPreview);
                    if (isSelfPermissionChange) setPermissions(updated.permissions);
                },
                revert: () => {
                    patchEmployee(targetId, previousEmployee);
                    if (isSelf) showSelf(previousEmployee);
                    releaseAvatarPreview();
                },
                pending: [{ employeeId: user?.id, store: EMPLOYEES_STORE, ids: [targetId] }],
                settle: () => {
                    clearPendingUpdate(targetId);
                    if (isSelfPermissionChange) setPendingPermissions(null);
                },
                reopen: (error) =>
                    employeeDialog.open({
                        mode: 'edit',
                        item: employee,
                        forceEnable: true,
                        pendingFiles: { avatarFile, recordFiles },
                        serverErrors: serverFieldErrorsOf(error),
                    }),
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
        enqueueUndoable(enqueue, {
            message: 'Employee will be deactivated',
            failure: 'Failed to deactivate employee',
            commit: () => EmployeeService.deleteEmployee({ id }),
            revert: () => patchEmployee(id, { is_deleted: false }),
            pending: [{ employeeId: user?.id, store: EMPLOYEES_STORE, ids: [id] }],
            settle: () => pendingDeactivate.remove(id),
        });
    };

    const handleRestore = (id: string) => {
        patchEmployee(id, { is_deleted: false });
        pendingReactivate.add(id);
        enqueueUndoable(enqueue, {
            message: 'Employee will be reactivated',
            failure: 'Failed to reactivate employee',
            commit: () => EmployeeService.restoreEmployee({ id }),
            onSuccess: (restored) => {
                if (restored === undefined) return;
                if (restored === null) removeEmployee(id);
                else applyUpdatedEmployee(restored);
            },
            revert: () => patchEmployee(id, { is_deleted: true }),
            pending: [{ employeeId: user?.id, store: EMPLOYEES_STORE, ids: [id] }],
            settle: () => pendingReactivate.remove(id),
        });
    };

    const actingIsOwner = user?.is_owner ?? false;

    const liveEmployeeOf = ({ mode, item, forceEnable }: EmployeeDialogInstance) => {
        if (mode === 'create' || forceEnable || !item) return item;
        const listed = items.find(({ id }) => id === item.id);
        return listed?.is_detailed ? listed : item;
    };

    const employeeDialogPropsOf = (instance: EmployeeDialogInstance) => {
        const employee = liveEmployeeOf(instance);
        return {
            initialData:
                instance.mode === 'create'
                    ? (instance.createData ?? undefined)
                    : employee
                      ? toFormData(employee)
                      : undefined,
            isOwner: employee?.is_owner ?? false,
            storage:
                instance.mode === 'create' || !employee
                    ? undefined
                    : (items.find(({ id }) => id === employee.id) ?? employee).storage,
        };
    };

    return {
        tab,
        setTab,
        displayItems,
        paginationResetKey,
        canWrite,
        writeLocked,
        canReadPerformance,
        canWritePerformance,
        canReadAttendance,
        canWriteAttendance,
        userId: user?.id,
        employeeDialog,
        actingIsOwner,
        employeeDialogPropsOf,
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
