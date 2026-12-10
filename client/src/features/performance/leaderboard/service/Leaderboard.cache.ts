import { clearStore, getRecord, putRecord } from 'services/indexedDb';
import type { LeaderboardEntry } from './LeaderboardService';

const LEADERBOARD_CACHE_ID = 'smoothed:all-time:scale-100000';

const STORE = 'DataPerformanceLeaderboard';
let cacheMutation = Promise.resolve();

interface LeaderboardRecord {
    id: string;
    entries: LeaderboardEntry[];
    created_at: number;
    updated_at: number;
}

export const getCachedLeaderboard = async (ownerId: string) => {
    await cacheMutation;
    const record = await getRecord<LeaderboardRecord>(ownerId, STORE, LEADERBOARD_CACHE_ID);
    if (!record) return;
    const entries = record.entries.map(({ employee_id, rank, rankScore }) => ({ employee_id, rank, rankScore }));
    if (record.entries.some((entry) => 'name' in entry || 'avatar_url' in entry || 'designation' in entry)) {
        await cacheLeaderboard(ownerId, entries);
    }
    return entries;
};

export const cacheLeaderboard = (ownerId: string, entries: LeaderboardEntry[]) =>
    (cacheMutation = cacheMutation.then(() =>
        putRecord<LeaderboardRecord>(ownerId, STORE, { id: LEADERBOARD_CACHE_ID, entries }),
    ));

export const clearLeaderboardCache = (ownerId: string) =>
    (cacheMutation = cacheMutation.then(() => clearStore(ownerId, STORE)));
