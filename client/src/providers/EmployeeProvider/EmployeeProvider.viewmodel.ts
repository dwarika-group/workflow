import { useState, useCallback, useRef, useEffect, useMemo, startTransition } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { jsonEqual, replaceByIdStable } from 'utils/pagination';
import { fetchProtectedBlob, evictProtectedBlob, getProtectedFileUrl } from 'hooks/useProtectedFile';
import { getCachedEmployees, cacheEmployee, reconcileCachedEmployees } from './EmployeeProvider.cache';
import { EmployeeService, fromSocketEmployee } from 'services/EmployeeService';
import type {
    Employee,
    EmployeeUpdateHandler,
    SessionInvalidatedHandler,
    EmployeeContextValue,
} from './EmployeeProvider.types';

export function useEmployeeViewModel(): EmployeeContextValue {
    const { user, updateUser } = useAuthContext();
    const employeeId = user?.id ?? null;
    const [employees, setEmployees] = useState<Employee[]>([]);
    const employeesRef = useRef<Employee[]>(employees);
    const employeeIdRef = useRef<string | null>(employeeId);
    const hasFreshDataRef = useRef(false);
    const updateHandlersRef = useRef<Set<EmployeeUpdateHandler>>(new Set());
    const sessionHandlersRef = useRef<Set<SessionInvalidatedHandler>>(new Set());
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

    const addEmployee = useCallback((employee: Employee) => {
        setEmployees((prev) => [...prev, { ...employee, is_pending: true }]);
    }, []);

    const removeEmployee = useCallback((id: string) => {
        setEmployees((prev) => prev.filter((e) => e.id !== id));
    }, []);

    const patchEmployee = useCallback((id: string, patch: Partial<Employee>) => {
        setEmployees((prev) => prev.map((e) => (e.id !== id ? e : { ...e, ...patch })));
        if (employeeIdRef.current) void cacheEmployee(employeeIdRef.current, { ...patch, id });
    }, []);

    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        getCachedEmployees(employeeId).then((cached) => {
            if (cancelled || hasFreshDataRef.current || cached.length === 0) return;
            startTransition(() => setEmployees(cached));
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId]);

    useEffect(() => {
        if (!employeeId) {
            hasFreshDataRef.current = false;
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setEmployees([]);
            return;
        }
        let retryTimer: ReturnType<typeof setTimeout>;
        const sync = () => {
            void EmployeeService.getList()
                .then((list) => {
                    hasFreshDataRef.current = true;
                    startTransition(() => setEmployees((prev) => replaceByIdStable(prev, list, jsonEqual)));
                    void reconcileCachedEmployees(employeeId, list);
                    list.forEach((e) => {
                        if (e.avatar_url) void fetchProtectedBlob(e.avatar_url, employeeId);
                    });
                })
                .catch(() => {
                    retryTimer = setTimeout(sync, 3000);
                });
        };
        sync();
        return () => clearTimeout(retryTimer);
    }, [employeeId]);

    useSocketEvents(
        {
            'employees:create': ({ employee }) => {
                const mapped = fromSocketEmployee(employee);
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
            'employees:modify': ({ employee }) => {
                const mapped = fromSocketEmployee(employee);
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
                        if (latestAvatarUrlsRef.current.get(mapped.id) === avatarUrl)
                            applyPatch({ avatar_url: avatarUrl });
                    };
                    applyPatch(otherFields);
                    void getProtectedFileUrl(avatarUrl, employeeIdRef.current).then(
                        applyLatestAvatar,
                        applyLatestAvatar,
                    );
                } else {
                    applyPatch(patch);
                }
                updateHandlersRef.current.forEach((h) => h(mapped));
                if (employeeIdRef.current)
                    void cacheEmployee(employeeIdRef.current, { ...patch, id: mapped.id, is_detailed: false });
            },
            'employees:deactivate': ({ id }) => {
                setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, is_deleted: true } : e)));
                if (employeeIdRef.current) void cacheEmployee(employeeIdRef.current, { id, is_deleted: true });
            },
            'employees:reactivate': ({ id }) => {
                setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, is_deleted: false } : e)));
                if (employeeIdRef.current) void cacheEmployee(employeeIdRef.current, { id, is_deleted: false });
            },
            'employees:session:invalidate': () => {
                sessionHandlersRef.current.forEach((h) => h());
            },
        },
        [updateUser],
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
            subscribeEmployeeUpdated,
            subscribeSessionInvalidated,
            getEmployeeById,
        ],
    );
}
