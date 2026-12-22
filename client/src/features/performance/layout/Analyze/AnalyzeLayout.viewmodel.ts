import { matchesSearchFields, searchKeywords } from 'utils/searchKeywords';
import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import type { Dayjs } from 'dayjs';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import { useAuthContext, useHasWriteAccess, useModuleMode } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useAppBar, useTimeFilters } from 'providers/LayoutProvider';
import { setStoreQuery } from 'providers/LayoutProvider/queryStore';
import { enqueueUndoable, useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import dayjs, { searchDateTokens, formatShortDate } from 'utils/dayjs';
import { ApiEndpoint, failureMessage, operationQueue, type OperationReconciliation } from 'services/apiClient';
import { useStoredList } from 'hooks/useStoredList';
import { serverFieldErrorsOf, useDialog } from 'components';
import { mergeById, restoreById, settleTempItems } from 'utils/pagination';
import type { Employee } from 'providers/EmployeeProvider';
import { PerformanceService, mapDiscredit } from 'features/performance/shared/service/PerformanceService';
import type { PerformanceResult, DiscreditItem } from 'features/performance/shared/service/PerformanceService';
import {
    DISPUTES_STORE,
    disputeScope,
    scopedDisputes,
    storeDisputes,
} from 'features/performance/disputes/Disputes.cache';
import type { StoredDispute } from 'features/performance/disputes/Disputes.cache';
import { getCachedAnalyze, cacheAnalyze, analyzeKey } from 'features/performance/analyze/Analyze.cache';
import { DISCREDITS_STORE, updateDiscredits } from 'features/performance/discredit/Discredit.cache';
import {
    holdSearchedDiscredit,
    onHeldDiscreditReleased,
    storedDiscreditIds,
    withHeldDiscredits,
} from 'features/performance/discredit/Discredit.pending';
import { RANGE_OPTIONS, getDefaultDate } from 'features/performance/analyze/utility/ranges';
import type { RangeOption } from 'features/performance/analyze/utility/ranges';
import { useLeaderboardViewModel } from 'features/performance/leaderboard/series/LeaderboardView.viewmodel';
import type { DiscreditInput } from 'features/performance/discredit/dialog';
import type { Discredit } from 'features/performance/discredit/record';
import { readTabId } from 'utils/tabs';
import {
    TABS,
    appendDiscreditPage,
    replaceDiscreditPage,
    tempDiscreditId,
    withCreatedDiscredit,
} from './AnalyzeLayout.model';
import type { DiscreditDialogInstance, DiscreditSearchState, DisputesState } from './AnalyzeLayout.types';
import type { TimeOrder } from 'utils/sortOrder';

export function useAnalyzeLayoutViewModel() {
    const { employees: employeeRecords, subscribeEmployeeUpdated, getEmployeeById } = useEmployeeContext();
    const activeEmployees = useMemo(() => employeeRecords.filter((e) => !e.is_deleted), [employeeRecords]);
    const { params, page } = useNavigationContext();
    const { enqueue } = useToastContext();
    const appBar = useAppBar('PERFORMANCE');
    const {
        query,
        filters: searchFilters,
        register,
        applyRegisteredConfig,
        setHistorySource,
        onSearch,
    } = appBar.search;
    const filters = useTimeFilters(searchFilters);
    const { canWrite, writeLocked } = useModuleMode('PERFORMANCE');
    const hasWriteAccess = useHasWriteAccess('PERFORMANCE');
    const { user } = useAuthContext();
    const authEmployee = useMemo(
        () => activeEmployees.find((e) => e.id === user?.id) ?? null,
        [activeEmployees, user?.id],
    );
    const selfEmployee = useMemo(() => {
        if (authEmployee) return authEmployee;
        if (!user) return null;
        return {
            id: user.id,
            name: user.name,
            phone_code: '',
            phone: user.phone,
            designation: user.designation,
            avatar_url: user.avatar_url,
            permissions: [] as Employee['permissions'],
            start_time: '',
            working_hours: 9,
            break_duration: 60,
        };
    }, [authEmployee, user]);
    const filterEmployeeOptions = hasWriteAccess ? activeEmployees : selfEmployee ? [selfEmployee] : [];
    const autoFetchedRef = useRef(false);
    const ownerIdRef = useRef(user?.id ?? null);
    useEffect(() => {
        ownerIdRef.current = user?.id ?? null;
    }, [user?.id]);
    const analyzeCacheRef = useRef<Map<string, PerformanceResult>>(new Map());

    const scoped = useScopedStorage();
    const [employee, setEmployee] = useState<Employee | null>(null);
    const [range, setRange] = useState<RangeOption>(
        () => RANGE_OPTIONS.find((o) => o.value === scoped.get(ScopedKey.dialog.range, '')) ?? RANGE_OPTIONS[0],
    );
    const preferredEmployeeId = scoped.get(ScopedKey.dialog.performance.employee, '');
    const preferredEmployee =
        hasWriteAccess && preferredEmployeeId
            ? (activeEmployees.find((candidate) => candidate.id === preferredEmployeeId) ?? null)
            : selfEmployee;
    const [date, setDate] = useState<Dayjs>(() => {
        const saved = scoped.get(ScopedKey.dialog.performance.from, '');
        return saved && dayjs(saved).isValid() ? dayjs(saved) : getDefaultDate(range.value);
    });
    const [report, setReport] = useState<{ key: string; result: PerformanceResult } | null>(null);
    const result = report?.result ?? null;
    const reportRequestRef = useRef(0);
    const reportStaleRef = useRef(false);
    const filterDialog = useDialog<null>();
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.performance, TABS[0].id)));
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        if (tab !== id) setStoreQuery('');
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.performance, id);
    };
    const storedDiscredits = useStoredList<DiscreditItem>(user?.id ?? null, DISCREDITS_STORE);
    const storedDisputes = useStoredList<StoredDispute>(user?.id ?? null, DISPUTES_STORE);
    const committedTemps = useRef(new Set<string>());
    const discreditDialog = useDialog<DiscreditDialogInstance>();
    const pendingDiscredits = useIdSet();
    const removePending = pendingDiscredits.removeMany;
    const filtersRef = useRef(filters);
    useEffect(() => {
        filtersRef.current = filters;
    }, [filters]);

    const [discreditSearch, setDiscreditSearch] = useState<DiscreditSearchState | null>(null);
    const [discreditSearchQuery, setDiscreditSearchQuery] = useState('');
    const activeDiscreditSearchRef = useRef<{ empId: string; cacheKey: string } | null>(null);

    const [disputeQuery, setDisputeQuery] = useState('');
    const [disputesRevision, setDisputesRevision] = useState(0);
    const [discreditPages, setDiscreditPages] = useState<Record<string, { page: number; hasNext: boolean }>>({});
    const activeDiscreditListRef = useRef(new Map<string, symbol>());
    const discreditArrivals = useRef(new Map<string, Map<string, boolean>>());
    const [discreditSearchRevision, setDiscreditSearchRevision] = useState(0);
    const loadMoreRef = useRef(new Set<string>());
    const [disputePage, setDisputePage] = useState<Omit<DisputesState, 'disputes'> | null>(null);
    const [disputeSearch, setDisputeSearch] = useState<DisputesState | null>(null);
    const disputesRequestRef = useRef(0);
    const disputesKey = employee
        ? `${employee.id}:${range.value}:${date.toISOString()}:${filters.order}:${disputeQuery}`
        : null;

    const doFetch = useCallback(
        (emp: Employee, rng: RangeOption, dt: Dayjs) => {
            reportStaleRef.current = false;
            const request = ++reportRequestRef.current;
            const owner = ownerIdRef.current;
            const reportDate = dt.toISOString();
            const cacheKey = analyzeKey(emp.id, rng.value, reportDate);
            const cached = analyzeCacheRef.current.get(cacheKey);
            setReport((current) =>
                current?.key === cacheKey ? current : cached ? { key: cacheKey, result: cached } : null,
            );
            if (!cached && owner) {
                void getCachedAnalyze(owner, emp.id, rng.value, reportDate).then((cachedResult) => {
                    if (!cachedResult || analyzeCacheRef.current.has(cacheKey) || request !== reportRequestRef.current)
                        return;
                    analyzeCacheRef.current.set(cacheKey, cachedResult);
                    startTransition(() =>
                        setReport((current) =>
                            current?.key === cacheKey ? current : { key: cacheKey, result: cachedResult },
                        ),
                    );
                });
            }
            void PerformanceService.getReport({ employeeId: emp.id, range: rng.value, date: reportDate })
                .then((fresh) => {
                    if (request !== reportRequestRef.current) return;
                    analyzeCacheRef.current.set(cacheKey, fresh);
                    startTransition(() => setReport({ key: cacheKey, result: fresh }));
                    if (owner) void cacheAnalyze(owner, emp.id, rng.value, reportDate, fresh);
                })
                .catch((error) => {
                    if (request === reportRequestRef.current)
                        enqueue({ message: failureMessage(error, 'Failed to load performance data') });
                });
        },
        [enqueue],
    );

    const storeDiscreditList = useCallback(
        (update: (list: DiscreditItem[]) => DiscreditItem[]) => {
            const owner = ownerIdRef.current;
            if (!owner) return Promise.resolve();
            return updateDiscredits(owner, (list) => {
                const next = update(list);
                const present = new Set(next.map(({ id }) => id));
                const released = [...committedTemps.current].filter((id) => !present.has(id));
                if (released.length) {
                    released.forEach((id) => committedTemps.current.delete(id));
                    removePending(released);
                }
                return next;
            });
        },
        [removePending],
    );

    const fetchDiscredits = useCallback(
        async (deducteeId: string, order: TimeOrder, page = 1) => {
            const owner = ownerIdRef.current;
            if (!owner) return;
            const request = Symbol();
            const arrivals = new Map<string, boolean>();
            activeDiscreditListRef.current.set(deducteeId, request);
            discreditArrivals.current.set(deducteeId, arrivals);
            try {
                const { discredits: items, pagination } = await PerformanceService.listDiscredits(
                    deducteeId,
                    page,
                    order,
                );
                if (activeDiscreditListRef.current.get(deducteeId) !== request || ownerIdRef.current !== owner) return;
                await storeDiscreditList((list) =>
                    page === 1
                        ? replaceDiscreditPage(list, deducteeId, items, arrivals, committedTemps.current)
                        : appendDiscreditPage(list, items, arrivals),
                );
                setDiscreditPages((prev) => ({
                    ...prev,
                    [`${deducteeId}:${order}`]: { page: pagination.current_page, hasNext: pagination.has_next },
                }));
            } catch (error) {
                if (activeDiscreditListRef.current.get(deducteeId) === request) {
                    enqueue({ message: failureMessage(error, 'Failed to load discredits') });
                }
            } finally {
                if (discreditArrivals.current.get(deducteeId) === arrivals)
                    discreditArrivals.current.delete(deducteeId);
            }
        },
        [enqueue, storeDiscreditList],
    );

    const fetchDisputes = useCallback(
        async (emp: Employee, rng: RangeOption, dt: Dayjs, page = 1, term = disputeQuery) => {
            const owner = ownerIdRef.current;
            if (!owner) return;
            const key = `${emp.id}:${rng.value}:${dt.toISOString()}:${filters.order}:${term}`;
            const request = ++disputesRequestRef.current;
            try {
                const { disputes: items, pagination } = await PerformanceService.listDisputes(
                    { employeeId: emp.id, range: rng.value, date: dt.toISOString() },
                    page,
                    filters.order,
                    term || undefined,
                );
                if (request !== disputesRequestRef.current || ownerIdRef.current !== owner) return;
                const loaded = { key, page: pagination.current_page, hasNext: pagination.has_next };
                if (term) {
                    setDisputeSearch((prev) => ({
                        ...loaded,
                        disputes: page === 1 || prev?.key !== key ? items : mergeById(prev.disputes, items),
                    }));
                    return;
                }
                await storeDisputes(owner, disputeScope(emp.id, rng.value, dt), items, page === 1);
                setDisputePage(loaded);
            } catch (error) {
                if (request === disputesRequestRef.current) {
                    enqueue({ message: failureMessage(error, 'Failed to load disputes') });
                }
            }
        },
        [enqueue, disputeQuery, filters.order],
    );

    const loadedDisputes = disputeQuery ? disputeSearch : disputePage;
    const handleDisputesLoadMore = useCallback(async () => {
        const loaded = loadedDisputes;
        if (!loaded?.hasNext || loaded.key !== disputesKey || !employee || loadMoreRef.current.has(loaded.key)) return;
        loadMoreRef.current.add(loaded.key);
        try {
            await fetchDisputes(employee, range, date, loaded.page + 1);
        } finally {
            loadMoreRef.current.delete(loaded.key);
        }
    }, [loadedDisputes, disputesKey, employee, range, date, fetchDisputes]);

    useEffect(() => {
        if (page === 'PERFORMANCE' && tab === 'DISPUTES' && employee) void fetchDisputes(employee, range, date);
    }, [page, tab, employee, range, date, fetchDisputes, disputesRevision]);

    useEffect(() => {
        const navEmp = params.performanceEmployee;
        if (!navEmp) return;
        setTab('ANALYZE');
        autoFetchedRef.current = true;
        const rng = range;
        setEmployee(navEmp);
        doFetch(navEmp, rng, date);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [params.performanceEmployee?.id]);

    useEffect(() => {
        if (page !== 'PERFORMANCE' || tab === 'LEADERBOARD') return;
        if (autoFetchedRef.current) return;
        if (!preferredEmployee) return;
        autoFetchedRef.current = true;
        setEmployee(preferredEmployee);
        doFetch(preferredEmployee, range, date);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, tab, preferredEmployee]);

    useEffect(() => {
        if (!authEmployee) return;
        setEmployee((prev) => (prev?.id === authEmployee.id ? authEmployee : prev));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [authEmployee?.id]);

    useEffect(() => {
        return subscribeEmployeeUpdated((updated) => {
            setEmployee((prev) => (prev?.id === updated.id ? { ...prev, ...updated } : prev));
        });
    }, [subscribeEmployeeUpdated]);

    useEffect(() => {
        if (page !== 'PERFORMANCE') return;
        if (!employee) return;
        if (tab !== 'DISCREDITS') return;
        void fetchDiscredits(employee.id, filters.order);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, tab, employee?.id, fetchDiscredits, filters.order]);

    const stateRef = useRef({
        page,
        employee,
        range,
        date,
        tab,
        hasWriteAccess,
        selfEmployee,
        disputeQuery,
        discreditSearchQuery,
    });
    useEffect(() => {
        stateRef.current = {
            page,
            employee,
            range,
            date,
            tab,
            hasWriteAccess,
            selfEmployee,
            disputeQuery,
            discreditSearchQuery,
        };
    });

    useEffect(() => {
        if (page === 'PERFORMANCE' && tab === 'ANALYZE' && employee && reportStaleRef.current) {
            doFetch(employee, range, date);
        }
    }, [page, tab, employee, range, date, doFetch]);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        if (page !== 'PERFORMANCE' || reconnectTick === 0) return;
        analyzeCacheRef.current.clear();
        const {
            employee: current,
            range: rng,
            date: dt,
            tab: activeTab,
            hasWriteAccess: mayViewOthers,
            selfEmployee: self,
        } = stateRef.current;
        if (!current) return;
        const emp = mayViewOthers || !self || current.id === self.id ? current : self;
        if (emp !== current) setEmployee(emp);
        doFetch(emp, rng, dt);
        if (activeTab === 'DISPUTES') setDisputesRevision((current) => current + 1);
        if (activeTab === 'DISCREDITS') void fetchDiscredits(emp.id, filtersRef.current.order);
    }, [page, reconnectTick, doFetch, fetchDiscredits]);

    const setSearchedDiscredits = (empId: string, update: (list: Discredit[]) => Discredit[]) => {
        if (empId !== stateRef.current.employee?.id) return;
        setDiscreditSearch((prev) => (prev ? { ...prev, discredits: update(prev.discredits) } : prev));
    };

    const markArrival = (deducteeId: string, id: string, present: boolean) =>
        discreditArrivals.current.get(deducteeId)?.set(id, present);

    const applyCreatedDiscredit = (created: Discredit) => {
        markArrival(created.deductee_id, created.id, true);
        void storeDiscreditList((list) => withCreatedDiscredit(list, created, committedTemps.current));
    };

    const applyModifiedDiscredit = (mapped: Discredit, fromServer = true) => {
        if (fromServer) {
            markArrival(mapped.deductee_id, mapped.id, true);
            setDiscreditSearchRevision((revision) => revision + 1);
        }
        const swap = (list: Discredit[]) =>
            list.some((d) => d.id === mapped.id) ? list.map((d) => (d.id === mapped.id ? mapped : d)) : list;
        void storeDiscreditList(swap);
        setSearchedDiscredits(mapped.deductee_id, swap);
    };

    const applyWithdrawnDiscredit = (id: string, empId: string, fromServer = true) => {
        if (fromServer) {
            markArrival(empId, id, false);
            setDiscreditSearchRevision((revision) => revision + 1);
        }
        const drop = (list: Discredit[]) => (list.some((d) => d.id === id) ? list.filter((d) => d.id !== id) : list);
        void storeDiscreditList(drop);
        setSearchedDiscredits(empId, drop);
    };

    const restoreDiscredit = (item: Discredit, storeIndex: number, searchIndex: number, searchKey?: string) => {
        if (storeIndex !== -1) void storeDiscreditList((list) => restoreById(list, item, storeIndex));
        if (searchIndex !== -1 && searchKey && activeDiscreditSearchRef.current?.cacheKey === searchKey)
            setSearchedDiscredits(item.deductee_id, (list) => restoreById(list, item, searchIndex));
    };

    useEffect(() => {
        const reconcileDiscredit = ({ endpoint, params, status, optimisticIds }: OperationReconciliation) => {
            const id = params?.id;
            const gone = new Set([...(optimisticIds ?? []), ...(id ? [id] : [])]);
            if (gone.size) void storeDiscreditList((list) => list.filter((item) => !gone.has(item.id)));
            if (id) {
                setDiscreditSearch((prev) =>
                    prev ? { ...prev, discredits: prev.discredits.filter((item) => item.id !== id) } : prev,
                );
            }
            if (status === 404 || (endpoint === ApiEndpoint.performance.withdrawDiscredit && status === 204)) return;
            const current = stateRef.current.employee;
            if (current) void fetchDiscredits(current.id, filtersRef.current.order);
        };
        return operationQueue.onReconciliation(reconcileDiscredit, ({ endpoint }) =>
            endpoint.startsWith('performance.'),
        );
    }, [fetchDiscredits, storeDiscreditList]);

    const refreshReportOnChange = () => {
        const current = stateRef.current;
        analyzeCacheRef.current.clear();
        reportStaleRef.current = true;
        reportRequestRef.current += 1;
        if (current.page === 'PERFORMANCE' && current.tab === 'ANALYZE' && current.employee) {
            doFetch(current.employee, current.range, current.date);
        }
    };

    useSocketEvents(
        {
            'pipelines:blueprint:modify': () => {
                if (stateRef.current.tab === 'DISPUTES') setDisputesRevision((revision) => revision + 1);
            },
            'pipelines:project:modify': () => {
                if (stateRef.current.tab === 'DISPUTES') setDisputesRevision((revision) => revision + 1);
            },
            'performance:disputes:invalidate': ({ employee_id }) => {
                const current = stateRef.current;
                if (current.employee?.id !== employee_id) return;
                setDisputesRevision((revision) => revision + 1);
                refreshReportOnChange();
            },
            'attendance:device:modify': refreshReportOnChange,
            'attendance:device:remove': refreshReportOnChange,
            'employees:modify': () => {
                const current = stateRef.current;
                if (current.tab === 'DISPUTES' && current.disputeQuery) setDisputesRevision((revision) => revision + 1);
                if (current.tab === 'DISCREDITS' && current.discreditSearchQuery)
                    setDiscreditSearchRevision((revision) => revision + 1);
            },
            'performance:discredit:create': ({ discredit }) => applyCreatedDiscredit(mapDiscredit(discredit)),
            'performance:discredit:modify': ({ discredit }) => applyModifiedDiscredit(mapDiscredit(discredit)),
            'performance:discredit:withdraw': ({ id, deductee_id }) => applyWithdrawnDiscredit(id, deductee_id),
        },
        [],
    );

    const handleApply = (emp: Employee | null, rng: RangeOption, dt: Dayjs, close: () => void) => {
        autoFetchedRef.current = true;
        setEmployee(emp);
        setRange(rng);
        setDate(dt);
        scoped.set(ScopedKey.dialog.range, rng.value);
        scoped.set(ScopedKey.dialog.performance.from, dt.format('YYYY-MM-DD'));
        if (emp) scoped.set(ScopedKey.dialog.performance.employee, emp.id);
        else scoped.remove(ScopedKey.dialog.performance.employee);
        close();
        if (!emp) {
            disputesRequestRef.current++;
            setDisputePage(null);
            setDisputeSearch(null);
            reportRequestRef.current++;
            setReport(null);
            return;
        }
        doFetch(emp, rng, dt);
    };

    const handleOpenDiscreditDialog = () => {
        if (!employee) return;
        discreditDialog.open({ mode: 'create', employeeId: employee.id, initialInputs: null, forceEnable: false });
    };

    const newTempDiscredits = (empId: string, deductorId: string, inputs: DiscreditInput[]): Discredit[] =>
        inputs.map((inp) => ({
            id: tempDiscreditId(),
            deductee_id: empId,
            deductor_id: deductorId,
            text: inp.text.trim(),
            points: inp.points,
            timestamp: new Date().toISOString(),
        }));

    const createTempDiscredits = (temps: Discredit[]) => {
        const ids = temps.map(({ id }) => id);
        const drop = () => {
            ids.forEach((id) => committedTemps.current.delete(id));
            removePending(ids);
            const dropped = new Set(ids);
            void storeDiscreditList((list) => list.filter((item) => !dropped.has(item.id)));
        };
        const commit = () => {
            ids.forEach((id) => committedTemps.current.add(id));
            return PerformanceService.createDiscredits(
                temps.map(({ deductor_id, deductee_id, text, points }) => ({ deductor_id, deductee_id, text, points })),
                ids,
            );
        };
        const apply = (created: Discredit[] | null | undefined) => {
            if (!created) return;
            created.forEach(({ deductee_id, id }) => markArrival(deductee_id, id, true));
            void storeDiscreditList((list) => settleTempItems(list, ids, created));
        };
        if (temps.length) {
            void storeDiscreditList((list) => [...temps, ...list]);
            pendingDiscredits.addMany(ids);
        }
        return { ids, drop, commit, apply };
    };

    const handleDiscreditsSaved = (items: DiscreditInput[], employeeId: string, close: () => void) => {
        if (!user) return;
        const temps = createTempDiscredits(newTempDiscredits(employeeId, user.id, items));
        close();
        enqueueUndoable(enqueue, {
            message: `${items.length === 1 ? 'Discredit' : 'Discredits'} will be created`,
            failure: 'Failed to create discredits',
            commit: temps.commit,
            onSuccess: temps.apply,
            revert: temps.drop,
            pending: [{ employeeId: user.id, store: DISCREDITS_STORE, ids: temps.ids }],
            reopen: (error) =>
                discreditDialog.open({
                    mode: 'create',
                    employeeId,
                    initialInputs: items,
                    forceEnable: true,
                    serverErrors: serverFieldErrorsOf(error),
                }),
        });
    };

    const findDiscredit = (empId: string, discreditId: string) =>
        storedDiscredits.find((d) => d.id === discreditId && d.deductee_id === empId) ??
        (empId === employee?.id ? discreditSearch?.discredits.find((d) => d.id === discreditId) : undefined);

    const handleEditDiscredit = (empId: string, discreditId: string) => {
        const item = findDiscredit(empId, discreditId);
        if (!item) return;
        discreditDialog.open({
            mode: 'edit',
            employeeId: empId,
            editTarget: item,
            initialInputs: [{ text: item.text, points: item.points }],
            forceEnable: false,
        });
    };

    const handleDiscreditEdited = (items: DiscreditInput[], instance: DiscreditDialogInstance, close: () => void) => {
        if (!user || instance.mode !== 'edit') return;
        const oldItem = instance.editTarget;
        const [primary, ...extraInputs] = items;
        const primaryUpdated: Discredit = { ...oldItem, text: primary.text.trim(), points: primary.points };
        const extras = createTempDiscredits(newTempDiscredits(instance.employeeId, user.id, extraInputs));
        applyModifiedDiscredit(primaryUpdated, false);
        pendingDiscredits.add(oldItem.id);
        const releaseSearched = holdSearchedDiscredit(oldItem.id, primaryUpdated);
        close();

        enqueueUndoable(enqueue, {
            message: 'Discredit will be updated',
            failure: 'Failed to update discredit',
            commit: async () => {
                const created = extras.ids.length
                    ? extras.commit().then(
                          (items) => ({ items }),
                          (error: unknown) => ({ error }),
                      )
                    : undefined;
                const discredit = await PerformanceService.modifyDiscredit(oldItem.id, {
                    text: primaryUpdated.text,
                    points: primaryUpdated.points,
                });
                return { discredit, created: await created };
            },
            onSuccess: ({ discredit, created }) => {
                if (created && 'error' in created) {
                    extras.drop();
                    enqueue({
                        message: failureMessage(created.error, 'Failed to create additional discredits'),
                        immediate: true,
                    });
                } else if (created) extras.apply(created.items);
                if (discredit === undefined) return;
                if (discredit) {
                    markArrival(discredit.deductee_id, discredit.id, true);
                    applyModifiedDiscredit(discredit, false);
                    return;
                }
                markArrival(oldItem.deductee_id, oldItem.id, false);
                applyWithdrawnDiscredit(oldItem.id, oldItem.deductee_id, false);
            },
            revert: () => {
                extras.drop();
                applyModifiedDiscredit(oldItem, false);
            },
            settle: () => {
                removePending([oldItem.id]);
                releaseSearched();
            },
            pending: [
                {
                    employeeId: user.id,
                    store: DISCREDITS_STORE,
                    ids: [...storedDiscreditIds(storedDiscredits, oldItem.id), ...extras.ids],
                },
            ],
            reopen: (error) =>
                discreditDialog.open({
                    mode: 'edit',
                    employeeId: instance.employeeId,
                    editTarget: oldItem,
                    initialInputs: items,
                    forceEnable: true,
                    serverErrors: serverFieldErrorsOf(error),
                }),
        });
    };

    const handleWithdrawDiscredit = (empId: string, discreditId: string) => {
        const item = findDiscredit(empId, discreditId);
        if (!item) return;
        const searchKey = activeDiscreditSearchRef.current?.cacheKey;
        const storeIndex = storedDiscredits.findIndex((d) => d.id === discreditId);
        const searchIndex = discreditSearch?.discredits.findIndex((d) => d.id === discreditId) ?? -1;
        applyWithdrawnDiscredit(discreditId, empId, false);
        const releaseSearched = holdSearchedDiscredit(discreditId, null);
        enqueueUndoable(enqueue, {
            message: 'Discredit will be withdrawn',
            failure: 'Failed to withdraw discredit',
            commit: () => PerformanceService.withdrawDiscredit(discreditId),
            revert: () => restoreDiscredit(item, storeIndex, searchIndex, searchKey),
            settle: releaseSearched,
            pending: [{ employeeId: user?.id, store: DISCREDITS_STORE, ids: [discreditId] }],
        });
    };

    const {
        entries: leaderboardEntries,
        hasNext: leaderboardHasNext,
        loadMore: handleLeaderboardLoadMore,
    } = useLeaderboardViewModel(page === 'PERFORMANCE' && tab === 'LEADERBOARD');

    const listTab = tab === 'DISPUTES' || tab === 'DISCREDITS';
    if (page === 'PERFORMANCE')
        register({
            searchEnabled: listTab,
            orderToggle: { list: listTab || 'disabled', search: listTab || 'disabled' },
            hint: tab === 'DISPUTES' ? 'Search disputes…' : 'Search discredits…',
        });

    useEffect(() => {
        if (page !== 'PERFORMANCE') return;
        applyRegisteredConfig();
        setHistorySource(tab === 'DISPUTES' || tab === 'DISCREDITS' ? tab : null);
        return () => setHistorySource(null);
    }, [page, tab, applyRegisteredConfig, setHistorySource]);

    onSearch((q) => {
        if (tab === 'DISPUTES') setDisputeQuery(q.trim());
        if (tab === 'DISCREDITS') setDiscreditSearchQuery(q.trim());
    });

    useEffect(() => {
        if (query.trim()) return;
        setDisputeQuery('');
        setDiscreditSearchQuery('');
    }, [query]);

    const loadDiscreditSearch = useCallback(
        async (deducteeId: string, term: string, order: TimeOrder, page = 1) => {
            const key = JSON.stringify([deducteeId, term, order]);
            if (loadMoreRef.current.has(key) && page !== 1) return;
            loadMoreRef.current.add(key);
            const request = { empId: deducteeId, cacheKey: key };
            activeDiscreditSearchRef.current = request;
            try {
                const result = await PerformanceService.searchDiscredits(deducteeId, term, page, order);
                if (activeDiscreditSearchRef.current !== request) return;
                const discredits = withHeldDiscredits(result.discredits);
                setDiscreditSearch((prev) => ({
                    discredits: page === 1 ? discredits : mergeById(prev?.discredits ?? [], discredits),
                    page: result.pagination.current_page,
                    hasNext: result.pagination.has_next,
                }));
            } catch (error) {
                if (activeDiscreditSearchRef.current === request)
                    enqueue({ message: failureMessage(error, 'Failed to load search results') });
            } finally {
                loadMoreRef.current.delete(key);
            }
        },
        [enqueue],
    );

    useEffect(
        () =>
            onHeldDiscreditReleased(() => {
                const current = stateRef.current;
                if (current.page === 'PERFORMANCE' && current.tab === 'DISCREDITS' && current.discreditSearchQuery)
                    setDiscreditSearchRevision((revision) => revision + 1);
            }),
        [],
    );

    useEffect(() => {
        if (page !== 'PERFORMANCE' || tab !== 'DISCREDITS' || !employee || !discreditSearchQuery) {
            activeDiscreditSearchRef.current = null;
            setDiscreditSearch(null);
            return;
        }
        const key = JSON.stringify([employee.id, discreditSearchQuery, filters.order]);
        if (activeDiscreditSearchRef.current?.cacheKey !== key) setDiscreditSearch(null);
        void loadDiscreditSearch(employee.id, discreditSearchQuery, filters.order);
    }, [
        page,
        tab,
        employee,
        discreditSearchQuery,
        filters.order,
        loadDiscreditSearch,
        reconnectTick,
        discreditSearchRevision,
    ]);

    const employeeId = employee?.id;
    const currentDiscredits = useMemo(
        () => (employeeId ? storedDiscredits.filter((item) => item.deductee_id === employeeId) : []),
        [storedDiscredits, employeeId],
    );
    const basePage = employeeId ? discreditPages[`${employeeId}:${filters.order}`] : undefined;
    const handleDiscreditSearchLoadMore = async () => {
        if (!employee) return;
        if (discreditSearchQuery && discreditSearch?.hasNext) {
            await loadDiscreditSearch(employee.id, discreditSearchQuery, filters.order, discreditSearch.page + 1);
        } else if (!discreditSearchQuery && basePage?.hasNext) {
            const key = `${employee.id}:${filters.order}`;
            if (loadMoreRef.current.has(key)) return;
            loadMoreRef.current.add(key);
            try {
                await fetchDiscredits(employee.id, filters.order, basePage.page + 1);
            } finally {
                loadMoreRef.current.delete(key);
            }
        }
    };
    const discreditKeywords = searchKeywords(discreditSearchQuery);
    const fieldsFor = (id: string | null) => {
        const person = id ? getEmployeeById(id) : null;
        return person ? [person.name, person.designation, person.department] : [];
    };
    const discreditMatches = (item: DiscreditItem) =>
        discreditKeywords.length > 0 &&
        matchesSearchFields(discreditKeywords, [
            item.text,
            `-${Math.abs(item.points)} points`,
            searchDateTokens(item.timestamp),
            formatShortDate(item.timestamp),
            dayjs(item.timestamp).year(),
            fieldsFor(item.deductor_id),
            fieldsFor(item.deductee_id),
        ]);
    const currentDiscreditById = new Map(currentDiscredits.map((item) => [item.id, item]));
    const displayDiscredits = (
        discreditSearchQuery
            ? mergeById(
                  (discreditSearch?.discredits ?? []).filter((row) => {
                      const current = currentDiscreditById.get(row.id);
                      return (
                          !current ||
                          (current.text === row.text && current.points === row.points) ||
                          discreditMatches(current)
                      );
                  }),
                  currentDiscredits.filter(discreditMatches),
              )
            : [...currentDiscredits]
    ).sort((a, b) => {
        const byDate = Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id.localeCompare(b.id);
        return filters.order === 'OLD' ? byDate : -byDate;
    });
    const discreditHasNext = discreditSearchQuery ? (discreditSearch?.hasNext ?? false) : (basePage?.hasNext ?? false);

    const rangeLabel = RANGE_OPTIONS.find((o) => o.value === range.value)?.label ?? '';

    const listedDisputes = useMemo(
        () =>
            employeeId
                ? scopedDisputes(storedDisputes, disputeScope(employeeId, range.value, date), filters.order)
                : [],
        [storedDisputes, employeeId, range.value, date, filters.order],
    );
    const displayDisputes = disputeQuery
        ? disputeSearch?.key === disputesKey
            ? disputeSearch.disputes
            : []
        : listedDisputes;
    const disputesHasNext = loadedDisputes?.key === disputesKey ? loadedDisputes.hasNext : false;

    const navTabs = TABS.map((t) =>
        t.id === 'DISCREDITS'
            ? { ...t, badge: currentDiscredits.length }
            : t.id === 'DISPUTES' && !disputeQuery
              ? { ...t, badge: listedDisputes.length }
              : t,
    );

    const discreditInputsOf = (instance: DiscreditDialogInstance) => {
        if (instance.mode !== 'edit' || instance.forceEnable) return instance.initialInputs ?? undefined;
        const { editTarget } = instance;
        const live =
            storedDiscredits.find((d) => d.id === editTarget.id) ??
            discreditSearch?.discredits.find((d) => d.id === editTarget.id);
        return live ? [{ text: live.text, points: live.points }] : instance.initialInputs;
    };

    const handleSaveDiscredits = (items: DiscreditInput[], instance: DiscreditDialogInstance, close: () => void) =>
        instance.mode === 'edit'
            ? handleDiscreditEdited(items, instance, close)
            : handleDiscreditsSaved(items, instance.employeeId, close);

    const hasDialogDiscredit = (instance: DiscreditDialogInstance) => {
        if (instance.mode !== 'edit') return true;
        const { employeeId, editTarget } = instance;
        const matches = (d: Discredit) => d.id === editTarget.id && d.deductee_id === employeeId;
        return storedDiscredits.some(matches) || !!discreditSearch?.discredits.some(matches);
    };

    return {
        canWrite,
        writeLocked,
        employee,
        filterEmployee: employee ?? preferredEmployee,
        filterEmployeeOptions,
        range,
        date,
        result,
        reportKey: report?.key,
        filterDialog,
        tab,
        setTab,
        discreditDialog,
        discreditInputsOf,
        handleSaveDiscredits,
        hasDialogDiscredit,
        pendingDiscreditIds: pendingDiscredits.ids,
        handleApply,
        handleOpenDiscreditDialog,
        handleEditDiscredit,
        handleWithdrawDiscredit,
        handleDiscreditSearchLoadMore,
        leaderboardEntries,
        leaderboardHasNext,
        handleLeaderboardLoadMore,
        displayDiscredits,
        discreditHasNext,
        displayDisputes,
        disputesHasNext,
        handleDisputesLoadMore,
        rangeLabel,
        navTabs,
    };
}
