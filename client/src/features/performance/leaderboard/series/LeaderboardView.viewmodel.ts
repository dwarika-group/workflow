import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useStoredList } from 'hooks/useStoredList';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { failureMessage } from 'services/apiClient';
import {
    LEADERBOARD_STORE,
    mergeLeaderboard,
    orderLeaderboard,
    removeLeaderboardEntry,
    storeLeaderboard,
    type StoredLeaderboardEntry,
} from '../service/Leaderboard.cache';
import { listLeaderboard, type LeaderboardEntry } from '../service/LeaderboardService';

interface LoadedPages {
    ownerId: string;
    page: number;
    hasNext: boolean;
}

export function useLeaderboardViewModel(active: boolean) {
    const { user } = useAuthContext();
    const ownerId = user?.id ?? null;
    const { enqueue } = useToastContext();
    const reconnectTick = useSocketReconnectTick();
    const [revision, setRevision] = useState(0);
    const [loaded, setLoaded] = useState<LoadedPages | null>(null);
    const loadedRef = useRef(loaded);
    const requestRef = useRef(0);
    const stored = useStoredList<StoredLeaderboardEntry>(ownerId, LEADERBOARD_STORE);

    const refresh = () => setRevision((current) => current + 1);
    const commitLoaded = useCallback((next: LoadedPages) => {
        loadedRef.current = next;
        setLoaded(next);
    }, []);

    useSocketEvents(
        {
            'performance:leaderboard:update': refresh,
            'employees:create': refresh,
            'employees:deactivate': ({ id }) => {
                if (ownerId) void removeLeaderboardEntry(ownerId, id);
                refresh();
            },
            'employees:reactivate': refresh,
        },
        [ownerId],
    );

    useEffect(() => {
        if (!active || !ownerId) return;
        let cancelled = false;
        const request = ++requestRef.current;
        const current = loadedRef.current;
        const pages = current?.ownerId === ownerId ? current.page : 1;
        void (async () => {
            const entries: LeaderboardEntry[] = [];
            for (let page = 1; page <= pages; page++) {
                const result = await listLeaderboard(page);
                if (cancelled || request !== requestRef.current) return;
                entries.push(...result.entries);
                if (!result.pagination.has_next || page === pages) {
                    await storeLeaderboard(ownerId, entries);
                    commitLoaded({
                        ownerId,
                        page: result.pagination.current_page,
                        hasNext: result.pagination.has_next,
                    });
                    return;
                }
            }
        })().catch((error) => {
            if (!cancelled && request === requestRef.current)
                enqueue({ message: failureMessage(error, 'Failed to load leaderboard') });
        });
        return () => {
            cancelled = true;
        };
    }, [active, commitLoaded, enqueue, ownerId, reconnectTick, revision]);

    const loadMore = useCallback(async () => {
        const current = loadedRef.current;
        if (!ownerId || current?.ownerId !== ownerId || !current.hasNext) return;
        const request = requestRef.current;
        try {
            const { entries, pagination } = await listLeaderboard(current.page + 1);
            if (request !== requestRef.current) return;
            await mergeLeaderboard(ownerId, entries);
            commitLoaded({ ownerId, page: pagination.current_page, hasNext: pagination.has_next });
        } catch (error) {
            if (request === requestRef.current)
                enqueue({ message: failureMessage(error, 'Failed to load leaderboard') });
        }
    }, [commitLoaded, enqueue, ownerId]);

    const entries = useMemo(() => orderLeaderboard(stored), [stored]);
    const hasNext = loaded?.ownerId === ownerId && loaded.hasNext;

    return { entries, hasNext, loadMore };
}
