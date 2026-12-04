import { matchesSearch, searchKeywords } from 'utils/searchKeywords';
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
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import dayjs, { searchDateTokens } from 'utils/dayjs';
import { failureMessage } from 'services/apiClient';
import { useContentDialogServerErrors } from 'components';
import { mergeById } from 'utils/pagination';
import type { Employee } from 'providers/EmployeeProvider';
import { PerformanceService, mapDiscredit } from 'features/performance/shared/service/PerformanceService';
import type { PerformanceResult, DiscreditItem } from 'features/performance/shared/service/PerformanceService';
import { cacheDisputes, getCachedDisputes } from 'features/performance/disputes/Disputes.cache';
import { getCachedAnalyze, cacheAnalyze, analyzeKey } from 'features/performance/analyze/Analyze.cache';
import {
    getCachedDiscredits,
    cacheDiscredits,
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
import { TABS, tempDiscreditId, withCreatedDiscredit } from './AnalyzeLayout.model';
import type { DiscreditDialogTarget, DiscreditSearchState, DisputesState } from './AnalyzeLayout.types';

export function useAnalyzeLayoutViewModel() {
    const { employees: employeeRecords, subscribeEmployeeUpdated } = useEmployeeContext();
    const activeEmployees = useMemo(() => employeeRecords.filter((e) => !e.is_deleted), [employeeRecords]);
    const { params, page } = useNavigationContext();
    const { enqueue } = useToastContext();
    const appBar = useAppBar('PERFORMANCE');
    const { query, filters, register, setEnabled, setHintText, setHistorySource, onSearch } = appBar.search;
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
    const [filterOpen, setFilterOpen] = useState(false);
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.performance, TABS[0].id)));
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.performance, id);
    };
    const [discredits, setDiscredits] = useState<Record<string, Discredit[]>>({});
    const [discreditDialogTarget, setDiscreditDialogTarget] = useState<DiscreditDialogTarget>(null);
    const [discreditForceEnable, setDiscreditForceEnable] = useState(false);
    const discreditServerErrors = useContentDialogServerErrors();
    const pendingDiscredits = useIdSet();

    const [discreditSearch, setDiscreditSearch] = useState<DiscreditSearchState | null>(null);
    const [discreditSearchQuery, setDiscreditSearchQuery] = useState('');
    const activeDiscreditSearchRef = useRef<{ empId: string; cacheKey: string } | null>(null);

    const [loadedDisputes, setDisputes] = useState<DisputesState | null>(null);
    const disputesRequestRef = useRef(0);
    const disputesKey = employee ? `${employee.id}:${range.value}:${date.toISOString()}` : null;
    const disputes = loadedDisputes?.key === disputesKey ? loadedDisputes : null;

    const doFetch = useCallback(
        (emp: Employee, rng: RangeOption, dt: Dayjs) => {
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
        (empId: string) => {
            fetchedDiscreditIdsRef.current.add(empId);
            const cacheKey = baseDiscreditKey(empId);
            const cached = discreditCacheRef.current.get(cacheKey);
            if (cached) {
                setDiscredits((prev) => ({ ...prev, [empId]: mergeById(prev[empId] ?? [], cached) }));
            } else if (ownerIdRef.current) {
                const ownerId = ownerIdRef.current;
                getCachedBaseDiscredits(ownerId, empId).then((cachedRows) => {
                    if (!cachedRows || discreditCacheRef.current.has(cacheKey)) return;
                    discreditCacheRef.current.set(cacheKey, cachedRows);
                    startTransition(() =>
                        setDiscredits((prev) => ({ ...prev, [empId]: mergeById(prev[empId] ?? [], cachedRows) })),
                    );
                });
            }
            PerformanceService.listDiscredits(empId)
                .then(({ discredits: items }) => {
                    discreditCacheRef.current.set(cacheKey, items);
                    startTransition(() =>
                        setDiscredits((prev) => ({ ...prev, [empId]: mergeById(prev[empId] ?? [], items) })),
                    );
                    if (ownerIdRef.current) void cacheBaseDiscredits(ownerIdRef.current, empId, items);
                })
                .catch((error) => {
                    fetchedDiscreditIdsRef.current.delete(empId);
                    enqueue({ message: failureMessage(error, 'Failed to load discredits') });
                });
        },
        [enqueue],
    );

    const fetchDisputes = useCallback(
        (emp: Employee, rng: RangeOption, dt: Dayjs, page = 1, useCached = true) => {
            const key = `${emp.id}:${rng.value}:${dt.toISOString()}`;
            const request = ++disputesRequestRef.current;
            const owner = ownerIdRef.current;
            let receivedFreshPage = false;
            if (owner && page === 1 && useCached) {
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
            return PerformanceService.listDisputes(
                { employeeId: emp.id, range: rng.value, date: dt.toISOString() },
                page,
            )
                .then((result) => {
                    if (request !== disputesRequestRef.current || ownerIdRef.current !== owner) return;
                    receivedFreshPage = true;
                    if (owner && page === 1) void cacheDisputes(owner, key, result.disputes);
                    setDisputes((prev) => ({
                        key,
                        disputes:
                            page === 1
                                ? result.disputes
                                : [...(prev?.key === key ? prev.disputes : []), ...result.disputes],
                        page: result.pagination.current_page,
                        hasNext: result.pagination.has_next,
                    }));
                })
                .catch((error) => {
                    if (request === disputesRequestRef.current) {
                        enqueue({ message: failureMessage(error, 'Failed to load disputes') });
                    }
                });
        },
        [enqueue],
    );

    const handleDisputesLoadMore = useCallback(async () => {
        if (!disputes?.hasNext || !employee) return;
        await fetchDisputes(employee, range, date, disputes.page + 1);
    }, [disputes, employee, range, date, fetchDisputes]);

    useEffect(() => {
        if (page !== 'PERFORMANCE' || tab === 'LEADERBOARD' || !employee) return;
        const key = `${employee.id}:${range.value}:${date.toISOString()}`;
        if (tab !== 'DISPUTES' && disputes?.key === key) return;
        fetchDisputes(employee, range, date, 1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, tab, employee?.id, range.value, date, fetchDisputes]);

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
        if (fetchedDiscreditIdsRef.current.has(employee.id)) return;
        fetchDiscredits(employee.id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, tab, employee?.id, fetchDiscredits]);

    const stateRef = useRef({ employee, range, date, tab, hasWriteAccess, selfEmployee });
    useEffect(() => {
        stateRef.current = { employee, range, date, tab, hasWriteAccess, selfEmployee };
    });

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
        if (activeTab === 'DISPUTES') void fetchDisputes(emp, rng, dt, 1, false);
        else setDisputes(null);
        fetchedDiscreditIdsRef.current.delete(emp.id);
        fetchDiscredits(emp.id);
    }, [page, reconnectTick, doFetch, fetchDiscredits, fetchDisputes]);

    const refreshReportAfterDiscredit = (employeeId: string) => {
        const current = stateRef.current;
        if (current.employee?.id === employeeId) doFetch(current.employee, current.range, current.date);
    };

    const cacheBaseBucket = (empId: string, rows: DiscreditItem[]) => {
        const cacheKey = baseDiscreditKey(empId);
        discreditCacheRef.current.set(cacheKey, rows);
        if (ownerIdRef.current) void cacheBaseDiscredits(ownerIdRef.current, empId, rows);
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

    const applyCreatedDiscredit = (mapped: Discredit) =>
        setEmployeeDiscredits(mapped.employee_id, (current) => withCreatedDiscredit(current, mapped), true);

    const applyModifiedDiscredit = (mapped: Discredit, cache = true) => {
        const swap = (list: Discredit[]) =>
            list.some((d) => d.id === mapped.id) ? list.map((d) => (d.id === mapped.id ? mapped : d)) : list;
        setEmployeeDiscredits(mapped.employee_id, swap, cache);
        setSearchedDiscredits(mapped.employee_id, swap);
    };

    const applyWithdrawnDiscredit = (id: string, empId: string, cache = true) => {
        const drop = (list: Discredit[]) => (list.some((d) => d.id === id) ? list.filter((d) => d.id !== id) : list);
        setEmployeeDiscredits(empId, drop, cache);
        setSearchedDiscredits(empId, drop);
    };

    const restoreDiscredit = (item: Discredit, listIndex: number, searchIndex: number, searchKey?: string) => {
        const putBack = (index: number) => (list: Discredit[]) =>
            list.some((d) => d.id === item.id)
                ? list
                : [...list.slice(0, Math.max(0, index)), item, ...list.slice(Math.max(0, index))];
        if (listIndex !== -1) setEmployeeDiscredits(item.employee_id, putBack(listIndex), false);
        if (searchIndex !== -1 && activeDiscreditSearchRef.current?.cacheKey === searchKey)
            setSearchedDiscredits(item.employee_id, putBack(searchIndex));
    };

    useSocketEvents(
        {
            'performance:discredit:create': ({ discredit }) => {
                if (!fetchedDiscreditIdsRef.current.has(discredit.employee_id)) return;
                applyCreatedDiscredit(mapDiscredit(discredit));
                refreshReportAfterDiscredit(discredit.employee_id);
            },
            'performance:discredit:modify': ({ discredit }) => {
                if (!fetchedDiscreditIdsRef.current.has(discredit.employee_id)) return;
                applyModifiedDiscredit(mapDiscredit(discredit));
                refreshReportAfterDiscredit(discredit.employee_id);
            },
            'performance:discredit:withdraw': ({ id, employee_id }) => {
                if (!fetchedDiscreditIdsRef.current.has(employee_id)) return;
                applyWithdrawnDiscredit(id, employee_id);
                refreshReportAfterDiscredit(employee_id);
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
        if (!employee) return;
        const empId = employee.id;
        const capturedInputs = items;
        const tempItems: Discredit[] = items.map((inp) => ({
            id: tempDiscreditId(),
            employee_id: empId,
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
                        employee_id: empId,
                        text: inp.text.trim(),
                        points: inp.points,
                    })),
                )
                    .then((created) => {
                        created.forEach(applyCreatedDiscredit);
                        refreshReportAfterDiscredit(empId);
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
        const item = discredits[empId]?.find((d) => d.id === discreditId);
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
        if (!employee || discreditDialogTarget?.mode !== 'edit') return;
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
            employee_id: empId,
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
                                  employee_id: empId,
                                  text: inp.text.trim(),
                                  points: inp.points,
                              })),
                          ).then(
                              (created) => created.forEach(applyCreatedDiscredit),
                              (err) => {
                                  dropExtras();
                                  enqueue({
                                      message: failureMessage(err, 'Failed to create additional discredits'),
                                      immediate: true,
                                  });
                                  throw err;
                              },
                          );

                return Promise.allSettled([primaryPromise, extraPromise])
                    .then(() => refreshReportAfterDiscredit(empId))
                    .finally(() => pendingDiscredits.removeMany(lockedIds));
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
                        refreshReportAfterDiscredit(empId);
                    },
                    (err) => {
                        restoreDiscredit(item, listIndex, searchIndex, searchKey);
                        enqueue({ message: failureMessage(err, 'Failed to withdraw discredit'), immediate: true });
                    },
                ),
            onUndo: () => restoreDiscredit(item, listIndex, searchIndex, searchKey),
        });
    };

    const leaderboardEntries = useLeaderboardViewModel(filters.year, page === 'PERFORMANCE' && tab === 'LEADERBOARD');

    if (page === 'PERFORMANCE')
        register({
            searchEnabled: tab === 'DISCREDITS',
            filtersEnabled: tab === 'DISCREDITS' || tab === 'LEADERBOARD',
            filtersPersistent: tab === 'LEADERBOARD',
            orderDisabled: tab === 'LEADERBOARD',
            filterScope: tab === 'LEADERBOARD' ? 'LEADERBOARD' : undefined,
            hint: 'Search discredits…',
        });

    useEffect(() => {
        if (page !== 'PERFORMANCE') return;
        setEnabled(
            tab === 'LEADERBOARD'
                ? { search: false, filter: { persistent: true, order: false, scope: 'LEADERBOARD' } }
                : tab === 'DISCREDITS'
                  ? { filter: true }
                  : false,
        );
        if (tab === 'DISCREDITS') setHintText('Search discredits…');
        setHistorySource(tab === 'DISCREDITS' ? 'DISCREDITS' : null);
        return () => setHistorySource(null);
    }, [page, tab, setEnabled, setHintText, setHistorySource]);

    onSearch((q, f) => {
        if (tab !== 'DISCREDITS' || !employee) return;
        const trimmed = q.trim();
        if (!trimmed) {
            setDiscreditSearch(null);
            setDiscreditSearchQuery('');
            return;
        }
        setDiscreditSearchQuery(trimmed);
        const empId = employee.id;
        const cacheKey = `${empId}:${trimmed.toLowerCase()}:${f.order}:${f.year ?? ''}`;
        activeDiscreditSearchRef.current = { empId, cacheKey };
        const cached = discreditCacheRef.current.get(cacheKey);
        if (cached) {
            setDiscreditSearch({ discredits: cached, page: 1, hasNext: false });
        } else if (ownerIdRef.current) {
            const ownerId = ownerIdRef.current;
            getCachedDiscredits(ownerId, empId, trimmed, f.order, f.year ?? null).then((cachedRows) => {
                if (!cachedRows || discreditCacheRef.current.has(cacheKey)) return;
                if (activeDiscreditSearchRef.current?.cacheKey !== cacheKey) return;
                discreditCacheRef.current.set(cacheKey, cachedRows);
                setDiscreditSearch({ discredits: cachedRows, page: 1, hasNext: false });
            });
        }
        PerformanceService.searchDiscredits(empId, trimmed, 1, f.order, f.year)
            .then((result) => {
                discreditCacheRef.current.set(cacheKey, result.discredits);
                if (activeDiscreditSearchRef.current?.cacheKey === cacheKey)
                    setDiscreditSearch({ discredits: result.discredits, page: 1, hasNext: result.pagination.has_next });
                if (ownerIdRef.current) {
                    void cacheDiscredits(
                        ownerIdRef.current,
                        empId,
                        trimmed,
                        f.order,
                        f.year ?? null,
                        result.discredits,
                    );
                }
            })
            .catch((error) => enqueue({ message: failureMessage(error, 'Search request failed') }));
    });

    useEffect(() => {
        if (!query.trim()) {
            activeDiscreditSearchRef.current = null;
            setDiscreditSearch(null);
            setDiscreditSearchQuery('');
        }
    }, [query]);

    const handleDiscreditSearchLoadMore = useCallback(async () => {
        if (!discreditSearch?.hasNext || !employee) return;
        const empId = employee.id;
        const result = await PerformanceService.searchDiscredits(
            empId,
            discreditSearchQuery,
            discreditSearch.page + 1,
            filters.order,
            filters.year,
        );
        const merged = mergeById(discreditSearch.discredits, result.discredits);
        setDiscreditSearch({
            discredits: merged,
            page: result.pagination.current_page,
            hasNext: result.pagination.has_next,
        });
        const cacheKey = `${empId}:${discreditSearchQuery.toLowerCase()}:${filters.order}:${filters.year ?? ''}`;
        discreditCacheRef.current.set(cacheKey, merged);
        if (ownerIdRef.current) {
            void cacheDiscredits(
                ownerIdRef.current,
                empId,
                discreditSearchQuery,
                filters.order,
                filters.year ?? null,
                merged,
            );
        }
    }, [discreditSearch, discreditSearchQuery, employee, filters]);

    const currentDiscredits = employee ? (discredits[employee.id] ?? []) : [];
    const discreditKeywords = searchKeywords(discreditSearchQuery);
    const matchingLiveDiscredits = discreditSearch
        ? currentDiscredits.filter((item) =>
              matchesSearch(discreditKeywords, item.text, employee?.name, searchDateTokens(item.timestamp)),
          )
        : [];
    const displayDiscredits = (
        discreditSearch ? mergeById(discreditSearch.discredits, matchingLiveDiscredits) : currentDiscredits
    )
        .filter(
            (item) =>
                discreditSearch === null || !filters.year || new Date(item.timestamp).getUTCFullYear() === filters.year,
        )
        .sort((a, b) => {
            const byDate = Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id.localeCompare(b.id);
            return discreditSearch !== null && filters.order === 'OLDEST' ? byDate : -byDate;
        });
    const discreditHasNext = discreditSearch !== null ? discreditSearch.hasNext : false;

    const rangeLabel = RANGE_OPTIONS.find((o) => o.value === range.value)?.label ?? '';

    const navTabs = TABS.map((t) =>
        t.id === 'DISCREDITS'
            ? { ...t, badge: currentDiscredits.length }
            : t.id === 'DISPUTES'
              ? { ...t, badge: disputes?.disputes.length ?? 0 }
              : t,
    );

    const liveDiscreditInitialInputs = useMemo(() => {
        if (discreditDialogTarget?.mode !== 'edit' || discreditForceEnable) return discreditDialogTarget?.initialInputs;
        const { editTarget } = discreditDialogTarget;
        const live = discredits[editTarget.employee_id]?.find((d) => d.id === editTarget.id);
        return live ? [{ text: live.text, points: live.points }] : discreditDialogTarget.initialInputs;
    }, [discreditDialogTarget, discreditForceEnable, discredits]);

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
