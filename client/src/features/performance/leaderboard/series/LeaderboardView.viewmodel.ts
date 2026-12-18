import { useEffect, useMemo, useState } from 'react';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useStoredList } from 'hooks/useStoredList';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { failureMessage } from 'services/apiClient';
import {
    LEADERBOARD_STORE,
    orderLeaderboard,
    removeLeaderboardEntry,
    storeLeaderboard,
    type StoredLeaderboardEntry,
} from '../service/Leaderboard.cache';
import { listLeaderboard } from '../service/LeaderboardService';

export function useLeaderboardViewModel(active: boolean) {
    const { user } = useAuthContext();
    const ownerId = user?.id ?? null;
    const { enqueue } = useToastContext();
    const reconnectTick = useSocketReconnectTick();
    const [revision, setRevision] = useState(0);
    const stored = useStoredList<StoredLeaderboardEntry>(ownerId, LEADERBOARD_STORE);

    const refresh = () => setRevision((current) => current + 1);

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
        void listLeaderboard()
            .then((entries) => {
                if (!cancelled) return storeLeaderboard(ownerId, entries);
            })
            .catch((error) => {
                if (!cancelled) enqueue({ message: failureMessage(error, 'Failed to load leaderboard') });
            });
        return () => {
            cancelled = true;
        };
    }, [active, enqueue, ownerId, reconnectTick, revision]);

    return useMemo(() => orderLeaderboard(stored), [stored]);
}
