import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useState, useCallback, useRef, useEffect, useMemo, startTransition } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useAuthContext, useModulePermission } from 'providers/AuthProvider';
import { clearLeaderboardCache } from 'features/performance/leaderboard/service/Leaderboard.cache';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { jsonEqual, replaceByIdStable } from 'utils/pagination';
import { fetchProtectedBlob, evictProtectedBlob, getProtectedFileUrl } from 'hooks/useProtectedFile';
import {
    getCachedEmployees,
    cacheEmployee,
    cacheEmployeeActivities,
    reconcileCachedEmployees,
} from './EmployeeProvider.cache';
import { applyEmployeeActivities, preserveEmployeeActivities } from './employeePresence';
import { EmployeeService, fromSocketEmployee, mapEmployeeRecords } from 'services/EmployeeService';
import type {
    Employee,
    EmployeeUpdateHandler,
    SessionInvalidatedHandler,
    EmployeeContextValue,
} from './EmployeeProvider.types';

export function useEmployeeViewModel(): EmployeeContextValue {
    const { user, updateUser } = useAuthContext();
    const { canRead: canReadEmployees } = useModulePermission('EMPLOYEES');
    const employeeId = user?.id ?? null;
    const reconnectTick = useSocketReconnectTick();
    const [employees, setEmployeeState] = useState<Employee[]>([]);
    const setEmployees = useCallback<Dispatch<SetStateAction<Employee[]>>>((action) => {
        setEmployeeState((previous) =>
            preserveEmployeeActivities(previous, typeof action === 'function' ? action(previous) : action),
        );
    }, []);
    const employeesRef = useRef<Employee[]>(employees);
    const employeeIdRef = useRef<string | null>(employeeId);
    const hasFreshDataRef = useRef(false);
    const directoryRevision = useRef(0);
    const updateHandlersRef = useRef<Set<EmployeeUpdateHandler>>(new Set());
    const sessionHandlersRef = useRef<Set<SessionInvalidatedHandler>>(new Set());
    const profileRequests = useRef(new Map<string, symbol>());
    const latestAvatarUrlsRef = useRef<Map<string, string>>(new Map());

    useEffect(() => {
        employeesRef.current = employees;
    }, [employees]);

    useEffect(() => {
        employeeIdRef.current = employeeId;
    }, [employeeId]);

    const subscribeEmployeeUpdated = useCallback((handler: EmployeeUpdateHandler) => {
        updateHandlersRef.current.add(handler);
        return () => {
            updateHandlersRef.current.delete(handler);
        };
    }, []);

    const subscribeSessionInvalidated = useCallback((handler: SessionInvalidatedHandler) => {
        sessionHandlersRef.current.add(handler);
        return () => {
            sessionHandlersRef.current.delete(handler);
        };
    }, []);

    const addEmployee = useCallback(
        (employee: Employee) => {
            setEmployees((prev) => [...prev, { ...employee, is_pending: true }]);
        },
        [setEmployees],
    );

    const removeEmployee = useCallback(
        (id: string) => {
            setEmployees((prev) => prev.filter((e) => e.id !== id));
        },
        [setEmployees],
    );

    const patchEmployee = useCallback(
        (id: string, patch: Partial<Employee>) => {
            setEmployees((prev) => prev.map((e) => (e.id !== id ? e : { ...e, ...patch })));
            if (employeeIdRef.current) void cacheEmployee(employeeIdRef.current, { ...patch, id });
        },
        [setEmployees],
    );

    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        const revision = directoryRevision.current;
        getCachedEmployees(employeeId).then((cached) => {
            if (cancelled || hasFreshDataRef.current || cached.length === 0 || revision !== directoryRevision.current)
                return;
            startTransition(() => setEmployees(cached));
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId, setEmployees]);

    useEffect(() => {
        if (!employeeId) {
            hasFreshDataRef.current = false;
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setEmployees([]);
            return;
        }
        let cancelled = false;
        let retryTimer: ReturnType<typeof setTimeout>;
        const sync = () => {
            const revision = directoryRevision.current;
            void EmployeeService.getList()
                .then((list) => {
                    if (cancelled) return;
                    if (revision !== directoryRevision.current) {
                        retryTimer = setTimeout(sync, 1000);
                        return;
                    }
                    hasFreshDataRef.current = true;
                    startTransition(() =>
                        setEmployees((prev) =>
                            replaceByIdStable(
                                prev,
                                [...list, ...prev.filter(({ is_pending }) => is_pending)],
                                jsonEqual,
                            ),
                        ),
                    );
                    void reconcileCachedEmployees(employeeId, list);
                    list.forEach((e) => {
                        if (e.avatar_url) void fetchProtectedBlob(e.avatar_url, employeeId);
                    });
                })
                .catch(() => {
                    if (cancelled) return;
                    retryTimer = setTimeout(sync, 3000);
                });
        };
        sync();
        return () => {
            cancelled = true;
            clearTimeout(retryTimer);
        };
    }, [employeeId, setEmployees, reconnectTick]);

    const applyCreatedEmployee = useCallback(
        (mapped: Employee) => {
            setEmployees((prev) => {
                if (prev.some((e) => e.id === mapped.id)) return prev;
                const idx = prev.findIndex((e) => e.phone === mapped.phone);
                if (idx !== -1)
                    return prev.map((e, i) =>
                        i === idx
                            ? { ...e, ...mapped, avatar_url: mapped.avatar_url ?? e.avatar_url, is_pending: false }
                            : e,
                    );
                return [...prev, mapped];
            });
            if (employeeIdRef.current) {
                void cacheEmployee(employeeIdRef.current, mapped);
                if (mapped.avatar_url) void fetchProtectedBlob(mapped.avatar_url, employeeIdRef.current);
            }
        },
        [setEmployees],
    );

    const applyUpdatedEmployee = useCallback(
        (mapped: Employee) => {
            const patch = Object.fromEntries(
                Object.entries(mapped).filter(([, v]) => v !== undefined),
            ) as Partial<Employee>;
            const previous = employeesRef.current.find((e) => e.id === mapped.id);
            const { avatar_url: avatarUrl, ...otherFields } = patch;
            const avatarChanged = avatarUrl !== undefined && previous?.avatar_url !== avatarUrl;
            if (avatarUrl !== undefined) latestAvatarUrlsRef.current.set(mapped.id, avatarUrl);
            const applyPatch = (fields: Partial<Employee>) => {
                setEmployees((prev) =>
                    prev.map((e) => (e.id !== mapped.id ? e : { ...e, ...fields, is_detailed: false })),
                );
                if (mapped.id === employeeIdRef.current) updateUser(fields);
            };
            if (employeeIdRef.current) {
                const ownerId = employeeIdRef.current;
                if (avatarChanged && previous?.avatar_url) evictProtectedBlob(previous.avatar_url, ownerId);
                if (patch.photo_url !== undefined && previous?.photo_url !== patch.photo_url)
                    evictProtectedBlob(previous?.photo_url, ownerId);
                if (patch.records !== undefined) {
                    const previousUrls = new Set((previous?.records ?? []).map((r) => r.url).filter(Boolean));
                    const nextUrls = new Set((patch.records ?? []).map((r) => r.url).filter(Boolean));
                    previousUrls.forEach((url) => {
                        if (url && !nextUrls.has(url)) evictProtectedBlob(url, ownerId);
                    });
                    nextUrls.forEach((url) => {
                        if (url && !previousUrls.has(url)) void fetchProtectedBlob(url, ownerId);
                    });
                }
            }
            if (avatarChanged && avatarUrl && employeeIdRef.current) {
                const applyLatestAvatar = () => {
                    if (latestAvatarUrlsRef.current.get(mapped.id) === avatarUrl) applyPatch({ avatar_url: avatarUrl });
                };
                applyPatch(otherFields);
                void getProtectedFileUrl(avatarUrl, employeeIdRef.current).then(applyLatestAvatar, applyLatestAvatar);
            } else {
                applyPatch(patch);
            }
            updateHandlersRef.current.forEach((h) => h(mapped));
            if (employeeIdRef.current)
                void cacheEmployee(employeeIdRef.current, { ...patch, id: mapped.id, is_detailed: false });
        },
        [updateUser, setEmployees],
    );

    const refreshSearchProfile = useCallback(
        (id: string) => {
            if (!canReadEmployees) return;
            const owner = employeeIdRef.current;
            const request = Symbol();
            profileRequests.current.set(id, request);
            void EmployeeService.getEmployee(id, true)
                .then((employee) => {
                    if (employeeIdRef.current !== owner || profileRequests.current.get(id) !== request) return;
                    const { birth_date, nationality, religion, marital_status } = employee;
                    patchEmployee(id, { birth_date, nationality, religion, marital_status });
                })
                .catch(() => {})
                .finally(() => {
                    if (profileRequests.current.get(id) === request) profileRequests.current.delete(id);
                });
        },
        [canReadEmployees, patchEmployee],
    );

    useSocketEvents(
        {
            'employees:create': ({ employee, profile_changed }) => {
                directoryRevision.current++;
                applyCreatedEmployee(fromSocketEmployee(employee));
                if (profile_changed) refreshSearchProfile(employee.id);
            },
            'employees:modify': ({ employee, profile_changed }) => {
                directoryRevision.current++;
                applyUpdatedEmployee(fromSocketEmployee(employee));
                if (profile_changed) refreshSearchProfile(employee.id);
            },
            'employees:records:modify': ({ employee_id, records }) => {
                applyUpdatedEmployee({
                    id: employee_id,
                    records: mapEmployeeRecords(employee_id, records),
                } as Employee);
            },
            'employees:activity': ({ employees: updates }) => {
                if (!employeeIdRef.current) return;
                setEmployees((prev) => applyEmployeeActivities(prev, updates));
                void cacheEmployeeActivities(employeeIdRef.current, updates);
            },
            'employees:deactivate': ({ id }) => {
                directoryRevision.current++;
                setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, is_deleted: true } : e)));
                if (!employeeIdRef.current) return;
                void cacheEmployee(employeeIdRef.current, { id, is_deleted: true });
                void clearLeaderboardCache(employeeIdRef.current);
            },
            'employees:reactivate': ({ id }) => {
                directoryRevision.current++;
                setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, is_deleted: false } : e)));
                if (!employeeIdRef.current) return;
                void cacheEmployee(employeeIdRef.current, { id, is_deleted: false });
                void clearLeaderboardCache(employeeIdRef.current);
            },
            'employees:session:invalidate': () => {
                sessionHandlersRef.current.forEach((h) => h());
            },
        },
        [applyCreatedEmployee, applyUpdatedEmployee, refreshSearchProfile, setEmployees],
    );

    const employeesById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
    const getEmployeeById = useCallback((id: string) => employeesById.get(id), [employeesById]);

    return useMemo(
        () => ({
            employees,
            setEmployees,
            addEmployee,
            removeEmployee,
            patchEmployee,
            applyCreatedEmployee,
            applyUpdatedEmployee,
            subscribeEmployeeUpdated,
            subscribeSessionInvalidated,
            getEmployeeById,
        }),
        [
            employees,
            setEmployees,
            addEmployee,
            removeEmployee,
            patchEmployee,
            applyCreatedEmployee,
            applyUpdatedEmployee,
            subscribeEmployeeUpdated,
            subscribeSessionInvalidated,
            getEmployeeById,
        ],
    );
}
