import { useEffect, useState } from 'react';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useToastContext } from 'providers/ToastProvider';
import { failureMessage } from 'services/apiClient';
import { listLeaderboard } from '../service/LeaderboardService';
import type { LeaderboardEntry } from '../service/LeaderboardService';

export function useLeaderboardViewModel(year: number, active: boolean) {
    const { enqueue } = useToastContext();
    const reconnectTick = useSocketReconnectTick();
    const [result, setResult] = useState<{ year: number; entries: LeaderboardEntry[] } | null>(null);

    useEffect(() => {
        if (!active) return;
        let cancelled = false;
        void listLeaderboard(year)
            .then((entries) => {
                if (!cancelled) setResult({ year, entries });
            })
            .catch((error) => {
                if (!cancelled) enqueue({ message: failureMessage(error, 'Failed to load leaderboard') });
            });
        return () => {
            cancelled = true;
        };
    }, [active, enqueue, reconnectTick, year]);

    return result?.year === year ? result.entries : null;
}
