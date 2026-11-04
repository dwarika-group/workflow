import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import { useTheme } from '@mui/material/styles';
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
import { useIsBusy } from 'services/apiClient';
import { useContentDialogServerErrors } from 'components';
import { mergeById } from 'utils/pagination';
import type { Employee } from 'providers/EmployeeProvider';
import { PerformanceService, scoreToGrade, mapDiscredit } from 'features/performance/shared/service/PerformanceService';
import type {
    PerformanceResult,
    PerformanceHistory,
    AttendanceDeviceSummary,
    DiscreditItem,
} from 'features/performance/shared/service/PerformanceService';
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
import { checkInPasses, officeHrsPasses, oooMinutesPasses } from 'features/performance/analyze/utility/attendance';
import type { DiscreditInput } from 'features/performance/discredit/dialog';
import type { Discredit } from 'features/performance/discredit/record';
import { readTabId } from 'utils/tabs';
import { TABS, genId } from './AnalyzeLayout.model';
import type { DiscreditDialogTarget, DiscreditSearchState, DetailsState } from './AnalyzeLayout.types';

export function useAnalyzeLayoutViewModel() {
    const theme = useTheme();
    const { employees: employeeRecords, subscribeEmployeeUpdated } = useEmployeeContext();
    const activeEmployees = useMemo(() => employeeRecords.filter((e) => !e.is_deleted), [employeeRecords]);
    const { params, page } = useNavigationContext();
    const { enqueue } = useToastContext();
    const appBar = useAppBar('PERFORMANCE');
    const { query, filters, register, setEnabled, setHintText, setHistorySource, onSearch } = appBar.search;
    const { canWrite, writeLocked } = useModuleMode('PERFORMANCE');
    const hasWriteAccess = useHasWriteAccess('PERFORMANCE');
    const isBusy = useIsBusy();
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
    const pendingTempDiscreditIdsRef = useRef<string[]>([]);
    const ownerIdRef = useRef(user?.id ?? null);
    useEffect(() => {
        ownerIdRef.current = user?.id ?? null;
    }, [user?.id]);
    const analyzeCacheRef = useRef<Map<string, PerformanceResult>>(new Map());
    const discreditCacheRef = useRef<Map<string, DiscreditItem[]>>(new Map());

    const scoped = useScopedStorage();
    const [employee, setEmployee] = useState<Employee | null>(null);
    const [range, setRangeState] = useState<RangeOption>(
        () => RANGE_OPTIONS.find((o) => o.value === scoped.get(ScopedKey.dialog.range, '')) ?? RANGE_OPTIONS[0],
    );
    const setRange = (rng: RangeOption) => {
        setRangeState(rng);
        scoped.set(ScopedKey.dialog.range, rng.value);
    };
    const [date, setDate] = useState<Dayjs>(() => getDefaultDate('WEEKLY'));
    const [result, setResult] = useState<PerformanceResult | null>(null);
    const [history, setHistory] = useState<PerformanceHistory | null>(null);
    const [attendance, setAttendance] = useState<AttendanceDeviceSummary[] | null>(null);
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
    const [animKey, setAnimKey] = useState(0);

    const [discreditSearch, setDiscreditSearch] = useState<DiscreditSearchState | null>(null);
    const [discreditSearchQuery, setDiscreditSearchQuery] = useState('');
    const activeDiscreditSearchRef = useRef<{ empId: string; cacheKey: string } | null>(null);

    const [details, setDetails] = useState<DetailsState | null>(null);

    const doFetch = useCallback(
        (emp: Employee, rng: RangeOption, dt: Dayjs) => {
            const cacheKey = analyzeKey(emp.id, rng.value, dt.toISOString());
            const cached = analyzeCacheRef.current.get(cacheKey);
            setResult(cached ?? null);
            setHistory(null);
            setAttendance(cached?.attendance ?? null);
            if (cached) {
                setAnimKey((k) => k + 1);
            } else if (ownerIdRef.current) {
                const ownerId = ownerIdRef.current;
                getCachedAnalyze(ownerId, emp.id, rng.value, dt.toISOString()).then((cachedResult) => {
                    if (!cachedResult || analyzeCacheRef.current.has(cacheKey)) return;
                    const current = stateRef.current;
                    if (current.employee?.id !== emp.id || current.range.value !== rng.value) return;
                    if (current.date.toISOString() !== dt.toISOString()) return;
                    analyzeCacheRef.current.set(cacheKey, cachedResult);
                    startTransition(() => {
                        setResult(cachedResult);
                        setAttendance(cachedResult.attendance);
                        setAnimKey((k) => k + 1);
                    });
                });
            }
            const payload = { employeeId: emp.id, range: rng.value, date: dt.toISOString() };
            Promise.all([PerformanceService.getReport(payload), PerformanceService.getHistory(payload)])
                .then(([r, h]) => {
                    analyzeCacheRef.current.set(cacheKey, r);
                    startTransition(() => {
                        setResult(r);
                        setHistory(h);
                        setAttendance(r.attendance);
                        setAnimKey((k) => k + 1);
                    });
                    if (ownerIdRef.current)
                        void cacheAnalyze(ownerIdRef.current, emp.id, rng.value, dt.toISOString(), r);
                })
                .catch(() => enqueue({ message: 'Failed to load performance data' }));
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
                .catch(() => {
                    fetchedDiscreditIdsRef.current.delete(empId);
                    enqueue({ message: 'Failed to load discredits' });
                });
        },
        [enqueue],
    );

    const fetchDetails = useCallback(
        (emp: Employee, rng: RangeOption, dt: Dayjs, page = 1) => {
            const key = `${emp.id}:${rng.value}:${dt.toISOString()}`;
            PerformanceService.listDetails({ employeeId: emp.id, range: rng.value, date: dt.toISOString() }, page)
                .then((result) => {
                    setDetails((prev) => ({
                        key,
                        details:
                            page === 1
                                ? result.details
                                : [...(prev?.key === key ? prev.details : []), ...result.details],
                        page: result.pagination.current_page,
                        hasNext: result.pagination.has_next,
                    }));
                })
                .catch(() => enqueue({ message: 'Failed to load pending tasks' }));
        },
        [enqueue],
    );

    const handleDetailsLoadMore = useCallback(async () => {
        if (!details?.hasNext || !employee) return;
        await fetchDetails(employee, range, date, details.page + 1);
    }, [details, employee, range, date, fetchDetails]);

    useLayoutEffect(() => {
        if (page !== 'PERFORMANCE') return;
        if (result && history) setAnimKey((k) => k + 1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page]);

    useEffect(() => {
        if (page !== 'PERFORMANCE' || !employee) return;
        const key = `${employee.id}:${range.value}:${date.toISOString()}`;
        if (details?.key === key) return;
        fetchDetails(employee, range, date, 1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, employee?.id, range.value, date, fetchDetails]);

    useEffect(() => {
        const navEmp = params.performanceEmployee;
        if (!navEmp) return;
        autoFetchedRef.current = true;
        const rng = range;
        const dt = getDefaultDate(rng.value);
        setEmployee(navEmp);
        setDate(dt);
        doFetch(navEmp, rng, dt);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [params.performanceEmployee?.id]);

    useEffect(() => {
        if (page !== 'PERFORMANCE') return;
        if (autoFetchedRef.current) return;
        if (!selfEmployee) return;
        autoFetchedRef.current = true;
        const rng = range;
        const dt = getDefaultDate(rng.value);
        setEmployee(selfEmployee);
        setDate(dt);
        doFetch(selfEmployee, rng, dt);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, selfEmployee?.id]);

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
    }, [page, employee?.id, fetchDiscredits]);

    const stateRef = useRef({ employee, result, range, date, hasWriteAccess, selfEmployee });
    useEffect(() => {
        stateRef.current = { employee, result, range, date, hasWriteAccess, selfEmployee };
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
            hasWriteAccess: mayViewOthers,
            selfEmployee: self,
        } = stateRef.current;
        if (!current) return;
        const emp = mayViewOthers || !self || current.id === self.id ? current : self;
        if (emp !== current) setEmployee(emp);
        doFetch(emp, rng, dt);
        fetchedDiscreditIdsRef.current.delete(emp.id);
        fetchDiscredits(emp.id);
    }, [page, reconnectTick, doFetch, fetchDiscredits]);

    const cacheBaseBucket = (empId: string, rows: DiscreditItem[]) => {
        const cacheKey = baseDiscreditKey(empId);
        discreditCacheRef.current.set(cacheKey, rows);
        if (ownerIdRef.current) void cacheBaseDiscredits(ownerIdRef.current, empId, rows);
    };

    useSocketEvents(
        {
            'performance:discredit:create': ({ discredit }) => {
                const empId = discredit.employee_id;
                if (!fetchedDiscreditIdsRef.current.has(empId)) return;
                const mapped = mapDiscredit(discredit);
                let tempId: string | null = null;
                if (pendingTempDiscreditIdsRef.current.length > 0) {
                    tempId = pendingTempDiscreditIdsRef.current.shift()!;
                }
                setDiscredits((prev) => {
                    const current = prev[empId] ?? [];
                    if (current.some((d) => d.id === mapped.id)) return prev;
                    const next = tempId ? current.map((d) => (d.id === tempId ? mapped : d)) : [mapped, ...current];
                    cacheBaseBucket(empId, next);
                    return { ...prev, [empId]: next };
                });
            },
            'performance:discredit:modify': ({ discredit }) => {
                const empId = discredit.employee_id;
                if (!fetchedDiscreditIdsRef.current.has(empId)) return;
                const mapped = mapDiscredit(discredit);
                setDiscredits((prev) => {
                    const next = (prev[empId] ?? []).map((d) => (d.id === mapped.id ? mapped : d));
                    cacheBaseBucket(empId, next);
                    return { ...prev, [empId]: next };
                });
                if (empId === stateRef.current.employee?.id) {
                    setDiscreditSearch((prev) =>
                        prev
                            ? { ...prev, discredits: prev.discredits.map((d) => (d.id === mapped.id ? mapped : d)) }
                            : prev,
                    );
                }
            },
            'performance:discredit:withdraw': ({ id, employee_id }) => {
                if (!fetchedDiscreditIdsRef.current.has(employee_id)) return;
                setDiscredits((prev) => {
                    const next = (prev[employee_id] ?? []).filter((d) => d.id !== id);
                    cacheBaseBucket(employee_id, next);
                    return { ...prev, [employee_id]: next };
                });
                if (employee_id === stateRef.current.employee?.id) {
                    setDiscreditSearch((prev) =>
                        prev ? { ...prev, discredits: prev.discredits.filter((d) => d.id !== id) } : prev,
                    );
                }
            },
        },
        [],
    );

    const handleApply = (emp: Employee | null, rng: RangeOption, dt: Dayjs) => {
        setEmployee(emp);
        setRange(rng);
        setDate(dt);
        setFilterOpen(false);
        setDetails(null);
        if (!emp) {
            setResult(null);
            setHistory(null);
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
            id: genId(),
            employee_id: empId,
            text: inp.text.trim(),
            points: inp.points,
            timestamp: new Date().toISOString(),
        }));
        const tempIdList = tempItems.map((i) => i.id);
        const tempIds = new Set(tempIdList);
        setDiscredits((prev) => ({ ...prev, [empId]: [...(prev[empId] ?? []), ...tempItems] }));
        pendingDiscredits.addMany(tempIdList);
        setDiscreditDialogTarget(null);
        enqueue({
            message: `${items.length === 1 ? 'Discredit' : 'Discredits'} will be created`,
            undo: true,
            onCommit: () => {
                pendingDiscredits.removeMany(tempIdList);
                pendingTempDiscreditIdsRef.current.push(...tempIdList);
                return PerformanceService.createDiscredit(
                    items.map((inp) => ({
                        employee_id: empId,
                        text: inp.text.trim(),
                        points: inp.points,
                    })),
                )
                    .then(() => {})
                    .catch((err) => {
                        pendingTempDiscreditIdsRef.current = pendingTempDiscreditIdsRef.current.filter(
                            (id) => !tempIds.has(id),
                        );
                        setDiscredits((prev) => ({
                            ...prev,
                            [empId]: (prev[empId] ?? []).filter((d) => !tempIds.has(d.id)),
                        }));
                        discreditServerErrors.captureFailure(err);
                        enqueue({
                            message: err instanceof Error ? err.message : 'Failed to add discredits',
                            immediate: true,
                        });
                        throw err;
                    });
            },
            onUndo: () => {
                pendingDiscredits.removeMany(tempIdList);
                setDiscredits((prev) => ({
                    ...prev,
                    [empId]: (prev[empId] ?? []).filter((d) => !tempIds.has(d.id)),
                }));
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
            id: genId(),
            employee_id: empId,
            text: inp.text.trim(),
            points: inp.points,
            timestamp: new Date().toISOString(),
        }));
        const extraTempIds = new Set(extraItems.map((i) => i.id));

        setDiscredits((prev) => {
            const existing = prev[empId] ?? [];
            const idx = existing.findIndex((d) => d.id === oldItem.id);
            const replacements = [primaryUpdated, ...extraItems];
            if (idx === -1) return { ...prev, [empId]: [...existing, ...replacements] };
            return {
                ...prev,
                [empId]: [...existing.slice(0, idx), ...replacements, ...existing.slice(idx + 1)],
            };
        });
        if (extraItems.length > 0) {
            pendingDiscredits.addMany([...extraTempIds]);
        }
        setDiscreditDialogTarget(null);

        enqueue({
            message: 'Discredit will be updated',
            undo: true,
            onCommit: () => {
                if (extraItems.length > 0) {
                    pendingDiscredits.removeMany([...extraTempIds]);
                }
                const primaryPromise = PerformanceService.modifyDiscredit(oldItem.id, {
                    text: items[0].text.trim(),
                    points: items[0].points,
                }).catch((err) => {
                    setDiscredits((prev) => ({
                        ...prev,
                        [empId]: (prev[empId] ?? []).map((d) => (d.id === primaryUpdated.id ? oldItem : d)),
                    }));
                    discreditServerErrors.captureFailure(err);
                    enqueue({
                        message: err instanceof Error ? err.message : 'Failed to update discredit',
                        immediate: true,
                    });
                    throw err;
                });

                const extraPromise =
                    extraItems.length === 0
                        ? Promise.resolve()
                        : (() => {
                              pendingTempDiscreditIdsRef.current.push(...extraItems.map((i) => i.id));
                              return PerformanceService.createDiscredit(
                                  items.slice(1).map((inp) => ({
                                      employee_id: empId,
                                      text: inp.text.trim(),
                                      points: inp.points,
                                  })),
                              ).catch((err) => {
                                  pendingTempDiscreditIdsRef.current = pendingTempDiscreditIdsRef.current.filter(
                                      (id) => !extraTempIds.has(id),
                                  );
                                  setDiscredits((prev) => ({
                                      ...prev,
                                      [empId]: (prev[empId] ?? []).filter((d) => !extraTempIds.has(d.id)),
                                  }));
                                  enqueue({
                                      message:
                                          err instanceof Error ? err.message : 'Failed to create additional discredits',
                                      immediate: true,
                                  });
                                  throw err;
                              });
                          })();

                return Promise.all([primaryPromise, extraPromise]).then(() => {});
            },
            onUndo: () => {
                if (extraItems.length > 0) {
                    pendingDiscredits.removeMany([...extraTempIds]);
                }
                setDiscredits((prev) => {
                    const existing = prev[empId] ?? [];
                    const filtered = existing.filter((d) => !extraTempIds.has(d.id));
                    return {
                        ...prev,
                        [empId]: filtered.map((d) => (d.id === primaryUpdated.id ? oldItem : d)),
                    };
                });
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
        const item = discredits[empId]?.find((d) => d.id === discreditId);
        if (!item) return;
        setDiscredits((prev) => ({
            ...prev,
            [empId]: (prev[empId] ?? []).filter((d) => d.id !== discreditId),
        }));
        enqueue({
            message: 'Discredit will be withdrawn',
            undo: true,
            onCommit: () => {
                PerformanceService.withdrawDiscredit(discreditId).catch(() => {
                    setDiscredits((prev) => {
                        const current = prev[empId] ?? [];
                        if (current.some((d) => d.id === item.id)) return prev;
                        return { ...prev, [empId]: [...current, item] };
                    });
                    enqueue({ message: 'Failed to withdraw discredit', immediate: true });
                });
            },
            onUndo: () => {
                setDiscredits((prev) => {
                    const current = prev[empId] ?? [];
                    if (current.some((d) => d.id === item.id)) return prev;
                    return { ...prev, [empId]: [...current, item] };
                });
            },
        });
    };

    const currentDiscredits = employee ? (discredits[employee.id] ?? []) : [];
    const totalDiscreditPts = currentDiscredits.reduce((sum, d) => sum + d.points, 0);
    const baseScore = result ? result.score1 + result.score2 : 0;
    const attendanceOffset =
        attendance && attendance.length > 0 && employee && employee.start_time != null
            ? attendance.reduce((totalPenalty, device) => {
                  const passedChecks =
                      checkInPasses(device.summary.avgCheckInTime, employee.start_time!) +
                      officeHrsPasses(device.summary.avgOfficeDuration, employee.working_hours ?? 0) +
                      oooMinutesPasses(device.summary.avgOooDuration, employee.break_duration ?? 0);
                  const failedChecks = 3 - passedChecks;
                  const devicePenalty = -5 * failedChecks;
                  return totalPenalty + devicePenalty;
              }, 0) / attendance.length
            : 0;
    const adjustedScore = Math.max(-100, Math.min(0, baseScore + totalDiscreditPts + attendanceOffset));
    const displayGrade = result ? scoreToGrade(adjustedScore) : (history?.grade ?? '');

    if (page === 'PERFORMANCE')
        register({
            searchEnabled: tab === 'DISCREDITS',
            filtersEnabled: tab === 'DISCREDITS',
            hint: 'Search discredits…',
        });

    useEffect(() => {
        if (page !== 'PERFORMANCE') return;
        setEnabled(tab === 'DISCREDITS' ? { filter: true } : false);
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
            .catch(() => enqueue({ message: 'Search failed' }));
    });

    useEffect(() => {
        if (!query.trim()) {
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
        const merged = [...discreditSearch.discredits, ...result.discredits];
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

    const displayDiscredits = discreditSearch !== null ? discreditSearch.discredits : currentDiscredits;
    const discreditHasNext = discreditSearch !== null ? discreditSearch.hasNext : false;

    const assignedColor = theme.palette.secondary.main;
    const completedColor = theme.palette.primary.main;
    const missedColor = theme.palette.error.main;
    const rangeLabel = RANGE_OPTIONS.find((o) => o.value === range.value)?.label ?? '';

    const navTabs = TABS.map((t) =>
        t.id === 'DISCREDITS'
            ? { ...t, badge: currentDiscredits.length }
            : t.id === 'DETAILS'
              ? { ...t, badge: details?.details.length ?? 0 }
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
        isBusy,
        employee,
        selfEmployee,
        filterEmployeeOptions,
        range,
        date,
        result,
        history,
        attendance,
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
        animKey,
        handleApply,
        handleOpenDiscreditDialog,
        handleDiscreditsSaved,
        handleEditDiscredit,
        handleDiscreditEdited,
        handleWithdrawDiscredit,
        handleDiscreditSearchLoadMore,
        displayGrade,
        displayDiscredits,
        discreditHasNext,
        displayDetails: details?.details ?? [],
        detailsHasNext: details?.hasNext ?? false,
        handleDetailsLoadMore,
        assignedColor,
        completedColor,
        missedColor,
        rangeLabel,
        navTabs,
    };
}
