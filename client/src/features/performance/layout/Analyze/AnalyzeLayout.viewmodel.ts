import { matchesChecklistSearch, checklistSearchKeywords } from 'utils/searchKeywords';
import { normalizeStoredFrequency } from 'utils/storedFrequency';
import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import type { Dayjs } from 'dayjs';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import { useAuthContext, useHasWriteAccess, useModuleMode } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useAppBar } from 'providers/LayoutProvider';
import { setStoreQuery } from 'providers/LayoutProvider/queryStore';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import dayjs, { searchDateTokens, formatShortDate } from 'utils/dayjs';
import { failureMessage } from 'services/apiClient';
import { useContentDialogServerErrors } from 'components';
import { mergeById } from 'utils/pagination';
import type { Employee } from 'providers/EmployeeProvider';
import { PerformanceService, mapDiscredit } from 'features/performance/shared/service/PerformanceService';
import type { PerformanceResult, DiscreditItem } from 'features/performance/shared/service/PerformanceService';
import { cacheDisputes, getCachedDisputes } from 'features/performance/disputes/Disputes.cache';
import { getCachedAnalyze, cacheAnalyze, analyzeKey } from 'features/performance/analyze/Analyze.cache';
import {
    getCachedBaseDiscredits,
    cacheBaseDiscredits,
    baseDiscreditKey,
} from 'features/performance/discredit/Discredit.cache';
import { RANGE_OPTIONS, getDefaultDate } from 'features/performance/analyze/utility/ranges';
import type { RangeOption } from 'features/performance/analyze/utility/ranges';
import { useLeaderboardViewModel } from 'features/performance/leaderboard/series/LeaderboardView.viewmodel';
import type { DiscreditInput } from 'features/performance/discredit/dialog';
import type { Discredit } from 'features/performance/discredit/record';
import { readTabId } from 'utils/tabs';
import { TABS, isTempDiscreditId, tempDiscreditId, withCreatedDiscredit } from './AnalyzeLayout.model';
import type { DiscreditDialogTarget, DiscreditSearchState, DisputesState } from './AnalyzeLayout.types';

export function useAnalyzeLayoutViewModel() {
    const { employees: employeeRecords, subscribeEmployeeUpdated, getEmployeeById } = useEmployeeContext();
    const activeEmployees = useMemo(() => employeeRecords.filter((e) => !e.is_deleted), [employeeRecords]);
    const { params, page } = useNavigationContext();
    const { enqueue } = useToastContext();
    const appBar = useAppBar('PERFORMANCE');
    const { query, filters, register, applyRegisteredConfig, setHistorySource, onSearch } = appBar.search;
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
    const fetchedDiscreditIdsRef = useRef<Set<string>>(new Set());
    const ownerIdRef = useRef(user?.id ?? null);
    useEffect(() => {
        ownerIdRef.current = user?.id ?? null;
    }, [user?.id]);
    const analyzeCacheRef = useRef<Map<string, PerformanceResult>>(new Map());
    const discreditCacheRef = useRef<Map<string, DiscreditItem[]>>(new Map());

    const scoped = useScopedStorage();
    const [employee, setEmployee] = useState<Employee | null>(null);
    const [range, setRange] = useState<RangeOption>(
        () =>
            RANGE_OPTIONS.find((o) => o.value === normalizeStoredFrequency(scoped.get(ScopedKey.dialog.range, ''))) ??
            RANGE_OPTIONS[0],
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
    const [filterOpen, setFilterOpen] = useState(false);
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.performance, TABS[0].id)));
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        if (tab !== id) setStoreQuery('');
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.performance, id);
    };
    const [discredits, setDiscredits] = useState<Record<string, Discredit[]>>({});
    const [discreditDialogTarget, setDiscreditDialogTarget] = useState<DiscreditDialogTarget>(null);
    const [discreditForceEnable, setDiscreditForceEnable] = useState(false);
    const discreditServerErrors = useContentDialogServerErrors();
    const pendingDiscredits = useIdSet();
    const pendingIdsRef = useRef(pendingDiscredits.ids);
    useEffect(() => {
        pendingIdsRef.current = pendingDiscredits.ids;
    }, [pendingDiscredits.ids]);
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
    const incomingDiscredits = useRef(new Map<string, Map<string, DiscreditItem | null>>());
    const [discreditSearchRevision, setDiscreditSearchRevision] = useState(0);
    const loadMoreRef = useRef(new Set<string>());
    const [loadedDisputes, setDisputes] = useState<DisputesState | null>(null);
    const disputesRequestRef = useRef(0);
    const disputesKey = employee
        ? `${employee.id}:${range.value}:${date.toISOString()}:${filters.order}:${disputeQuery}`
        : null;
    const disputes = loadedDisputes?.key === disputesKey ? loadedDisputes : null;
    const disputesPageRef = useRef<DisputesState | null>(null);
    useEffect(() => {
        disputesPageRef.current = disputes;
    }, [disputes]);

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

    const fetchDiscredits = useCallback(
        async (deducteeId: string, order: 'NEWEST' | 'OLDEST', page = 1) => {
            const owner = ownerIdRef.current;
            const request = Symbol();
            const incoming = incomingDiscredits.current.get(deducteeId) ?? new Map<string, DiscreditItem | null>();
            incomingDiscredits.current.set(deducteeId, incoming);
            activeDiscreditListRef.current.set(deducteeId, request);
            fetchedDiscreditIdsRef.current.add(deducteeId);
            const key = baseDiscreditKey(deducteeId, order);
            let fresh = false;
            const cached = discreditCacheRef.current.get(key);
            if (page === 1 && owner && !cached) {
                void getCachedBaseDiscredits(owner, deducteeId, order).then((items) => {
                    if (!items || fresh || activeDiscreditListRef.current.get(deducteeId) !== request) return;
                    setDiscredits((prev) => ({ ...prev, [deducteeId]: mergeById(items, prev[deducteeId] ?? []) }));
                });
            }
            try {
                const { discredits: items, pagination } = await PerformanceService.listDiscredits(
                    deducteeId,
                    page,
                    order,
                );
                if (activeDiscreditListRef.current.get(deducteeId) !== request || ownerIdRef.current !== owner) return;
                fresh = true;
                const socketItems = [...incoming.values()].filter((item): item is DiscreditItem => item !== null);
                const found = mergeById(items, socketItems).filter((item) => incoming.get(item.id) !== null);
                const confirmed = (
                    page === 1 ? found : mergeById(discreditCacheRef.current.get(key) ?? [], found)
                ).filter((item) => incoming.get(item.id) !== null);
                discreditCacheRef.current.set(key, confirmed);
                setDiscredits((prev) => ({
                    ...prev,
                    [deducteeId]: mergeById(
                        page === 1
                            ? (prev[deducteeId] ?? []).filter((item) => pendingIdsRef.current.has(item.id))
                            : (prev[deducteeId] ?? []),
                        found,
                    ).filter((item) => incoming.get(item.id) !== null),
                }));
                setDiscreditPages((prev) => ({
                    ...prev,
                    [key]: { page: pagination.current_page, hasNext: pagination.has_next },
                }));
                if (owner) void cacheBaseDiscredits(owner, deducteeId, order, confirmed);
            } catch (error) {
                if (activeDiscreditListRef.current.get(deducteeId) === request) {
                    enqueue({ message: failureMessage(error, 'Failed to load discredits') });
                }
            } finally {
                if (activeDiscreditListRef.current.get(deducteeId) === request)
                    incomingDiscredits.current.delete(deducteeId);
            }
        },
        [enqueue],
    );

    const fetchDisputes = useCallback(
        (emp: Employee, rng: RangeOption, dt: Dayjs, page = 1, useCached = true, term = disputeQuery) => {
            const key = `${emp.id}:${rng.value}:${dt.toISOString()}:${filters.order}:${term}`;
            const request = ++disputesRequestRef.current;
            const owner = ownerIdRef.current;
            let receivedFreshPage = false;
            if (owner && page === 1 && useCached && !term) {
                void getCachedDisputes(owner, key).then((cached) => {
                    if (
                        !cached ||
                        receivedFreshPage ||
                        request !== disputesRequestRef.current ||
                        ownerIdRef.current !== owner
                    )
                        return;
                    setDisputes((prev) =>
                        prev?.key === key ? prev : { key, disputes: cached, page: 1, hasNext: false },
                    );
                });
            }
            const payload = { employeeId: emp.id, range: rng.value, date: dt.toISOString() };
            const previous = disputesPageRef.current;
            const pages = page === 1 && previous?.key === key ? previous.page : 1;
            return Promise.all(
                Array.from({ length: pages }, (_, index) =>
                    PerformanceService.listDisputes(payload, page + index, filters.order, term || undefined),
                ),
            )
                .then((results) => {
                    const matching = results.filter(
                        ({ pagination }) => pagination.current_page <= pagination.total_pages,
                    );
                    const end = matching.at(-1) ?? results[0]!;
                    const incoming = matching.flatMap(({ disputes }) => disputes);
                    if (request !== disputesRequestRef.current || ownerIdRef.current !== owner) return;
                    receivedFreshPage = true;
                    setDisputes((prev) => {
                        const disputes =
                            page === 1 ? incoming : mergeById(prev?.key === key ? prev.disputes : [], incoming);
                        if (owner && !term) void cacheDisputes(owner, key, disputes);
                        return { key, disputes, page: end.pagination.current_page, hasNext: end.pagination.has_next };
                    });
                })
                .catch((error) => {
                    if (request === disputesRequestRef.current) {
                        enqueue({ message: failureMessage(error, 'Failed to load disputes') });
                    }
                });
        },
        [enqueue, disputeQuery, filters.order],
    );

    const handleDisputesLoadMore = useCallback(async () => {
        if (!disputes?.hasNext || !employee || loadMoreRef.current.has(disputes.key)) return;
        loadMoreRef.current.add(disputes.key);
        try {
            await fetchDisputes(employee, range, date, disputes.page + 1);
        } finally {
            loadMoreRef.current.delete(disputes.key);
        }
    }, [disputes, employee, range, date, fetchDisputes]);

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
        discreditCacheRef.current.clear();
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

    const cacheBaseBucket = (empId: string, rows: DiscreditItem[]) => {
        const order = filtersRef.current.order;
        const cacheKey = baseDiscreditKey(empId, order);
        discreditCacheRef.current.set(cacheKey, rows);
        if (ownerIdRef.current)
            void cacheBaseDiscredits(
                ownerIdRef.current,
                empId,
                order,
                rows.filter((row) => !isTempDiscreditId(row.id)),
            );
    };

    const setEmployeeDiscredits = (empId: string, update: (list: Discredit[]) => Discredit[], cache: boolean) =>
        setDiscredits((prev) => {
            const current = prev[empId] ?? [];
            const next = update(current);
            if (next === current) return prev;
            if (cache) cacheBaseBucket(empId, next);
            return { ...prev, [empId]: next };
        });

    const setSearchedDiscredits = (empId: string, update: (list: Discredit[]) => Discredit[]) => {
        if (empId !== stateRef.current.employee?.id) return;
        setDiscreditSearch((prev) => (prev ? { ...prev, discredits: update(prev.discredits) } : prev));
    };

    const applyCreatedDiscredit = (mapped: Discredit) => {
        incomingDiscredits.current.get(mapped.deductee_id)?.set(mapped.id, mapped);
        setEmployeeDiscredits(mapped.deductee_id, (current) => withCreatedDiscredit(current, mapped), true);
    };

    const applyModifiedDiscredit = (mapped: Discredit, cache = true) => {
        if (cache) {
            incomingDiscredits.current.get(mapped.deductee_id)?.set(mapped.id, mapped);
            setDiscreditSearchRevision((revision) => revision + 1);
        }
        const swap = (list: Discredit[]) =>
            list.some((d) => d.id === mapped.id) ? list.map((d) => (d.id === mapped.id ? mapped : d)) : list;
        setEmployeeDiscredits(mapped.deductee_id, swap, cache);
        setSearchedDiscredits(mapped.deductee_id, swap);
    };

    const applyWithdrawnDiscredit = (id: string, empId: string, cache = true) => {
        if (cache) {
            incomingDiscredits.current.get(empId)?.set(id, null);
            setDiscreditSearchRevision((revision) => revision + 1);
        }
        const drop = (list: Discredit[]) => (list.some((d) => d.id === id) ? list.filter((d) => d.id !== id) : list);
        setEmployeeDiscredits(empId, drop, cache);
        setSearchedDiscredits(empId, drop);
    };

    const restoreDiscredit = (item: Discredit, listIndex: number, searchIndex: number, searchKey?: string) => {
        const putBack = (index: number) => (list: Discredit[]) =>
            list.some((d) => d.id === item.id)
                ? list
                : [...list.slice(0, Math.max(0, index)), item, ...list.slice(Math.max(0, index))];
        if (listIndex !== -1) setEmployeeDiscredits(item.deductee_id, putBack(listIndex), false);
        if (searchIndex !== -1 && activeDiscreditSearchRef.current?.cacheKey === searchKey)
            setSearchedDiscredits(item.deductee_id, putBack(searchIndex));
    };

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
            'performance:discredit:create': ({ discredit }) => {
                if (!fetchedDiscreditIdsRef.current.has(discredit.deductee_id)) return;
                applyCreatedDiscredit(mapDiscredit(discredit));
            },
            'performance:discredit:modify': ({ discredit }) => {
                if (!fetchedDiscreditIdsRef.current.has(discredit.deductee_id)) return;
                applyModifiedDiscredit(mapDiscredit(discredit));
            },
            'performance:discredit:withdraw': ({ id, deductee_id }) => {
                if (!fetchedDiscreditIdsRef.current.has(deductee_id)) return;
                applyWithdrawnDiscredit(id, deductee_id);
            },
        },
        [],
    );

    const handleApply = (emp: Employee | null, rng: RangeOption, dt: Dayjs) => {
        autoFetchedRef.current = true;
        setEmployee(emp);
        setRange(rng);
        setDate(dt);
        scoped.set(ScopedKey.dialog.range, rng.value);
        scoped.set(ScopedKey.dialog.performance.from, dt.format('YYYY-MM-DD'));
        if (emp) scoped.set(ScopedKey.dialog.performance.employee, emp.id);
        else scoped.remove(ScopedKey.dialog.performance.employee);
        setFilterOpen(false);
        if (!emp) {
            disputesRequestRef.current++;
            setDisputes(null);
            reportRequestRef.current++;
            setReport(null);
            return;
        }
        doFetch(emp, rng, dt);
    };

    const handleOpenDiscreditDialog = () => {
        setDiscreditDialogTarget({ mode: 'create', initialInputs: null });
        setDiscreditForceEnable(false);
        discreditServerErrors.clear();
    };

    const handleDiscreditsSaved = (items: DiscreditInput[]) => {
        if (!employee || !user) return;
        const empId = employee.id;
        const capturedInputs = items;
        const tempItems: Discredit[] = items.map((inp) => ({
            id: tempDiscreditId(),
            deductee_id: empId,
            deductor_id: user.id,
            text: inp.text.trim(),
            points: inp.points,
            timestamp: new Date().toISOString(),
        }));
        const tempIdList = tempItems.map((i) => i.id);
        const tempIds = new Set(tempIdList);
        const dropTemps = () => setEmployeeDiscredits(empId, (list) => list.filter((d) => !tempIds.has(d.id)), false);
        setEmployeeDiscredits(empId, (list) => [...[...tempItems].reverse(), ...list], false);
        pendingDiscredits.addMany(tempIdList);
        setDiscreditDialogTarget(null);
        enqueue({
            message: `${items.length === 1 ? 'Discredit' : 'Discredits'} will be created`,
            undo: true,
            onCommit: () =>
                PerformanceService.createDiscredit(
                    items.map((inp) => ({
                        deductor_id: user.id,
                        deductee_id: empId,
                        text: inp.text.trim(),
                        points: inp.points,
                    })),
                )
                    .then((created) => {
                        dropTemps();
                        created.forEach(applyCreatedDiscredit);
                    })
                    .catch((err) => {
                        dropTemps();
                        discreditServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to add discredits'),
                            immediate: true,
                        });
                        throw err;
                    })
                    .finally(() => pendingDiscredits.removeMany(tempIdList)),
            onUndo: () => {
                pendingDiscredits.removeMany(tempIdList);
                dropTemps();
            },
            restore: () => {
                setDiscreditDialogTarget({ mode: 'create', initialInputs: capturedInputs });
                setDiscreditForceEnable(true);
                discreditServerErrors.restore();
            },
        });
    };

    const handleEditDiscredit = (empId: string, discreditId: string) => {
        const item =
            discredits[empId]?.find((d) => d.id === discreditId) ??
            discreditSearch?.discredits.find((d) => d.id === discreditId && d.deductee_id === empId);
        if (!item) return;
        setDiscreditDialogTarget({
            mode: 'edit',
            editTarget: item,
            initialInputs: [{ text: item.text, points: item.points }],
        });
        setDiscreditForceEnable(false);
        discreditServerErrors.clear();
    };

    const handleDiscreditEdited = (items: DiscreditInput[]) => {
        if (!employee || !user || discreditDialogTarget?.mode !== 'edit') return;
        const empId = employee.id;
        const oldItem = discreditDialogTarget.editTarget;
        const capturedInputs = items;
        const primaryUpdated: Discredit = {
            ...oldItem,
            text: items[0].text.trim(),
            points: items[0].points,
        };
        const extraItems: Discredit[] = items.slice(1).map((inp) => ({
            id: tempDiscreditId(),
            deductee_id: empId,
            deductor_id: user.id,
            text: inp.text.trim(),
            points: inp.points,
            timestamp: new Date().toISOString(),
        }));
        const extraTempIds = new Set(extraItems.map((i) => i.id));
        const lockedIds = [oldItem.id, ...extraTempIds];
        const dropExtras = () =>
            setEmployeeDiscredits(empId, (list) => list.filter((d) => !extraTempIds.has(d.id)), false);

        applyModifiedDiscredit(primaryUpdated, false);
        if (extraItems.length > 0)
            setEmployeeDiscredits(empId, (list) => [...[...extraItems].reverse(), ...list], false);
        pendingDiscredits.addMany(lockedIds);
        setDiscreditDialogTarget(null);

        enqueue({
            message: 'Discredit will be updated',
            undo: true,
            onCommit: () => {
                const primaryPromise = PerformanceService.modifyDiscredit(oldItem.id, {
                    text: items[0].text.trim(),
                    points: items[0].points,
                }).then(
                    (saved) => applyModifiedDiscredit(saved),
                    (err) => {
                        applyModifiedDiscredit(oldItem, false);
                        discreditServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to update discredit'),
                            immediate: true,
                        });
                        throw err;
                    },
                );

                const extraPromise =
                    extraItems.length === 0
                        ? Promise.resolve()
                        : PerformanceService.createDiscredit(
                              items.slice(1).map((inp) => ({
                                  deductor_id: user.id,
                                  deductee_id: empId,
                                  text: inp.text.trim(),
                                  points: inp.points,
                              })),
                          ).then(
                              (created) => {
                                  dropExtras();
                                  created.forEach(applyCreatedDiscredit);
                              },
                              (err) => {
                                  dropExtras();
                                  enqueue({
                                      message: failureMessage(err, 'Failed to create additional discredits'),
                                      immediate: true,
                                  });
                                  throw err;
                              },
                          );

                return Promise.allSettled([primaryPromise, extraPromise]).finally(() =>
                    pendingDiscredits.removeMany(lockedIds),
                );
            },
            onUndo: () => {
                pendingDiscredits.removeMany(lockedIds);
                dropExtras();
                applyModifiedDiscredit(oldItem, false);
            },
            restore: () => {
                setDiscreditDialogTarget({
                    mode: 'edit',
                    editTarget: oldItem,
                    initialInputs: capturedInputs,
                });
                setDiscreditForceEnable(true);
                discreditServerErrors.restore();
            },
        });
    };

    const handleWithdrawDiscredit = (empId: string, discreditId: string) => {
        const listed = discredits[empId] ?? [];
        const searched = empId === employee?.id ? (discreditSearch?.discredits ?? []) : [];
        const item = listed.find((d) => d.id === discreditId) ?? searched.find((d) => d.id === discreditId);
        if (!item) return;
        const listIndex = listed.findIndex((d) => d.id === discreditId);
        const searchIndex = searched.findIndex((d) => d.id === discreditId);
        const searchKey = activeDiscreditSearchRef.current?.cacheKey;
        applyWithdrawnDiscredit(discreditId, empId, false);
        enqueue({
            message: 'Discredit will be withdrawn',
            undo: true,
            onCommit: () =>
                PerformanceService.withdrawDiscredit(discreditId).then(
                    () => {
                        applyWithdrawnDiscredit(discreditId, empId);
                    },
                    (err) => {
                        restoreDiscredit(item, listIndex, searchIndex, searchKey);
                        enqueue({ message: failureMessage(err, 'Failed to withdraw discredit'), immediate: true });
                    },
                ),
            onUndo: () => restoreDiscredit(item, listIndex, searchIndex, searchKey),
        });
    };

    const leaderboardEntries = useLeaderboardViewModel(page === 'PERFORMANCE' && tab === 'LEADERBOARD');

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
        async (deducteeId: string, term: string, order: 'NEWEST' | 'OLDEST', page = 1) => {
            const key = JSON.stringify([deducteeId, term, order]);
            if (loadMoreRef.current.has(key) && page !== 1) return;
            loadMoreRef.current.add(key);
            const request = { empId: deducteeId, cacheKey: key };
            activeDiscreditSearchRef.current = request;
            try {
                const result = await PerformanceService.searchDiscredits(deducteeId, term, page, order);
                if (activeDiscreditSearchRef.current !== request) return;
                setDiscreditSearch((prev) => ({
                    discredits: page === 1 ? result.discredits : mergeById(prev?.discredits ?? [], result.discredits),
                    page: result.pagination.current_page,
                    hasNext: result.pagination.has_next,
                }));
            } catch (error) {
                if (activeDiscreditSearchRef.current === request)
                    enqueue({ message: failureMessage(error, 'Search request failed') });
            } finally {
                loadMoreRef.current.delete(key);
            }
        },
        [enqueue],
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

    const currentDiscredits = employee ? (discredits[employee.id] ?? []) : [];
    const basePage = employee ? discreditPages[baseDiscreditKey(employee.id, filters.order)] : undefined;
    const handleDiscreditSearchLoadMore = async () => {
        if (!employee) return;
        if (discreditSearchQuery && discreditSearch?.hasNext) {
            await loadDiscreditSearch(employee.id, discreditSearchQuery, filters.order, discreditSearch.page + 1);
        } else if (!discreditSearchQuery && basePage?.hasNext) {
            const key = baseDiscreditKey(employee.id, filters.order);
            if (loadMoreRef.current.has(key)) return;
            loadMoreRef.current.add(key);
            try {
                await fetchDiscredits(employee.id, filters.order, basePage.page + 1);
            } finally {
                loadMoreRef.current.delete(key);
            }
        }
    };
    const discreditKeywords = checklistSearchKeywords(discreditSearchQuery);
    const fieldsFor = (id: string | null) => {
        const person = id ? getEmployeeById(id) : null;
        return person ? [person.name, person.designation, person.department] : [];
    };
    const discreditMatches = (item: DiscreditItem) =>
        discreditKeywords.length > 0 &&
        matchesChecklistSearch(discreditKeywords, [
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
        return filters.order === 'OLDEST' ? byDate : -byDate;
    });
    const discreditHasNext = discreditSearchQuery ? (discreditSearch?.hasNext ?? false) : (basePage?.hasNext ?? false);

    const rangeLabel = RANGE_OPTIONS.find((o) => o.value === range.value)?.label ?? '';

    const navTabs = TABS.map((t) =>
        t.id === 'DISCREDITS'
            ? { ...t, badge: currentDiscredits.length }
            : t.id === 'DISPUTES' && !disputeQuery
              ? { ...t, badge: disputes?.disputes.length ?? 0 }
              : t,
    );

    const liveDiscreditInitialInputs = useMemo(() => {
        if (discreditDialogTarget?.mode !== 'edit' || discreditForceEnable) return discreditDialogTarget?.initialInputs;
        const { editTarget } = discreditDialogTarget;
        const live =
            discredits[editTarget.deductee_id]?.find((d) => d.id === editTarget.id) ??
            discreditSearch?.discredits.find((d) => d.id === editTarget.id);
        return live ? [{ text: live.text, points: live.points }] : discreditDialogTarget.initialInputs;
    }, [discreditDialogTarget, discreditForceEnable, discredits, discreditSearch]);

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
        filterOpen,
        setFilterOpen,
        tab,
        setTab,
        discreditDialogTarget,
        liveDiscreditInitialInputs,
        setDiscreditDialogTarget,
        discreditForceEnable,
        discreditServerErrors: discreditServerErrors.serverErrors,
        pendingDiscreditIds: pendingDiscredits.ids,
        handleApply,
        handleOpenDiscreditDialog,
        handleDiscreditsSaved,
        handleEditDiscredit,
        handleDiscreditEdited,
        handleWithdrawDiscredit,
        handleDiscreditSearchLoadMore,
        leaderboardEntries,
        displayDiscredits,
        discreditHasNext,
        displayDisputes: disputes?.disputes ?? [],
        disputesHasNext: disputes?.hasNext ?? false,
        handleDisputesLoadMore,
        rangeLabel,
        navTabs,
    };
}
