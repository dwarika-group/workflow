import { useEffect, useRef, useState } from 'react';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { failureMessage } from 'services/apiClient';
import { cacheLeaderboard, getCachedLeaderboard } from '../service/Leaderboard.cache';
import { listLeaderboard } from '../service/LeaderboardService';
import type { LeaderboardEntry } from '../service/LeaderboardService';

export function useLeaderboardViewModel(year: number, active: boolean) {
    const { user } = useAuthContext();
    const ownerId = user?.id;
    const { enqueue } = useToastContext();
    const reconnectTick = useSocketReconnectTick();
    const [result, setResult] = useState<{ ownerId: string; year: number; entries: LeaderboardEntry[] } | null>(null);
    const [revision, setRevision] = useState(0);
    const latestRevision = useRef(0);

    const invalidate = (deactivatedId?: string) => {
        if (!ownerId) return;
        latestRevision.current += 1;
        if (deactivatedId) {
            setResult((current) =>
                current?.ownerId === ownerId
                    ? {
                          ...current,
                          entries: current.entries.filter((entry) => entry.employee_id !== deactivatedId),
                      }
                    : current,
            );
        }
        setRevision(latestRevision.current);
    };

    useSocketEvents(
        {
            'employees:deactivate': ({ id }) => invalidate(id),
            'employees:reactivate': () => invalidate(),
        },
        [ownerId],
    );

    useEffect(() => {
        if (!active || !ownerId) return;
        let cancelled = false;
        let hasFreshResult = false;
        const isCurrent = () => !cancelled && revision === latestRevision.current;
        void getCachedLeaderboard(ownerId, year).then((entries) => {
            if (!entries || !isCurrent() || hasFreshResult) return;
            setResult((current) =>
                current?.ownerId === ownerId && current.year === year ? current : { ownerId, year, entries },
            );
        });
        void listLeaderboard(year)
            .then((entries) => {
                if (!isCurrent()) return;
                hasFreshResult = true;
                setResult({ ownerId, year, entries });
                void cacheLeaderboard(ownerId, year, entries);
            })
            .catch((error) => {
                if (isCurrent()) enqueue({ message: failureMessage(error, 'Failed to load leaderboard') });
            });
        return () => {
            cancelled = true;
        };
    }, [active, enqueue, ownerId, reconnectTick, revision, year]);

    return result && result.ownerId === ownerId && result.year === year ? result.entries : null;
}
