import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePendingChanges } from 'hooks/usePendingChanges';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { failureMessage } from 'services/apiClient';
import { mergeById, type PaginationMeta } from 'utils/pagination';
import { searchKeywords } from 'utils/searchKeywords';
import type { ToastContextValue } from 'providers/ToastProvider/ToastProvider.types';
import { AttendanceService } from 'features/attendance/shared/service/AttendanceService';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import { DEVICES_STORE } from 'features/attendance/devices/Device.cache';
import { mergeDeviceSearchResults, type DeviceOrder } from 'features/attendance/devices/deviceList.model';

const NO_DEVICES: AttendanceDevice[] = [];

interface DeviceSearchResult {
    key: string;
    items: AttendanceDevice[];
    pagination: PaginationMeta;
}

export function useDeviceSearch({
    ownerId,
    active,
    query,
    order,
    devices,
    enqueue,
}: {
    ownerId: string | null;
    active: boolean;
    query: string;
    order: DeviceOrder;
    devices: AttendanceDevice[];
    enqueue: ToastContextValue['enqueue'];
}) {
    const reconnectTick = useSocketReconnectTick();
    const [refreshTick, setRefreshTick] = useState(0);
    const [result, setResult] = useState<DeviceSearchResult | null>(null);
    const requestRef = useRef(0);
    const loadingRef = useRef(false);
    const searching = active && !!query && !!ownerId;
    const key = JSON.stringify([query, order]);

    const load = useCallback(
        async (term: string, page: number, sort: DeviceOrder, request: number) => {
            loadingRef.current = true;
            try {
                const next = await AttendanceService.searchDevices(term, page, sort);
                if (request !== requestRef.current) return;
                setResult((prev) => ({
                    key: JSON.stringify([term, sort]),
                    items: page === 1 || !prev ? next.devices : mergeById(prev.items, next.devices),
                    pagination: next.pagination,
                }));
            } catch (error) {
                if (request === requestRef.current)
                    enqueue({ message: failureMessage(error, 'Failed to load search results') });
            } finally {
                if (request === requestRef.current) loadingRef.current = false;
            }
        },
        [enqueue],
    );

    useEffect(() => {
        const request = ++requestRef.current;
        loadingRef.current = false;
        if (!searching) {
            setResult(null);
            return;
        }
        void load(query, 1, order, request);
    }, [searching, query, order, refreshTick, reconnectTick, load]);

    const current = searching && result?.key === key ? result : null;
    const pendingItems = usePendingChanges(ownerId, DEVICES_STORE, current?.items ?? NO_DEVICES);
    const items = useMemo(
        () => (current ? mergeDeviceSearchResults(pendingItems, devices, searchKeywords(query), order) : NO_DEVICES),
        [current, pendingItems, devices, query, order],
    );

    const refresh = useCallback(() => setRefreshTick((tick) => tick + 1), []);

    const dropItem = useCallback((id: string) => {
        setResult((prev) => (prev ? { ...prev, items: prev.items.filter((device) => device.id !== id) } : prev));
    }, []);

    const loadMore = useCallback(() => {
        if (!current?.pagination.has_next || loadingRef.current) return;
        void load(query, current.pagination.current_page + 1, order, ++requestRef.current);
    }, [current, load, query, order]);

    return {
        searching,
        items,
        hasNextPage: current?.pagination.has_next ?? false,
        loadMore,
        refresh,
        dropItem,
    };
}
