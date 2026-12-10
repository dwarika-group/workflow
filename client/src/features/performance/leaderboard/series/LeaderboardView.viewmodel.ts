import { useEffect, useRef, useState } from 'react';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { failureMessage } from 'services/apiClient';
import { cacheLeaderboard, getCachedLeaderboard } from '../service/Leaderboard.cache';
import { listLeaderboard } from '../service/LeaderboardService';
import type { LeaderboardEntry } from '../service/LeaderboardService';

export function useLeaderboardViewModel(active: boolean) {
    const { user } = useAuthContext();
    const ownerId = user?.id;
    const { enqueue } = useToastContext();
    const reconnectTick = useSocketReconnectTick();
    const [result, setResult] = useState<{ ownerId: string; entries: LeaderboardEntry[] } | null>(null);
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
            'performance:leaderboard:update': () => invalidate(),
            'employees:create': () => invalidate(),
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
        void getCachedLeaderboard(ownerId).then((entries) => {
            if (!entries || !isCurrent() || hasFreshResult) return;
            setResult((current) => (current?.ownerId === ownerId ? current : { ownerId, entries }));
        });
        void listLeaderboard()
            .then((entries) => {
                if (!isCurrent()) return;
                hasFreshResult = true;
                setResult({ ownerId, entries });
                void cacheLeaderboard(ownerId, entries);
            })
            .catch((error) => {
                if (isCurrent()) enqueue({ message: failureMessage(error, 'Failed to load leaderboard') });
            });
        return () => {
            cancelled = true;
        };
    }, [active, enqueue, ownerId, reconnectTick, revision]);

    return result && result.ownerId === ownerId ? result.entries : null;
}
