import { clearStore, getRecord, putRecord } from 'services/indexedDb';
import type { LeaderboardEntry } from './LeaderboardService';

const STORE = 'DataPerformanceLeaderboard';
let cacheMutation = Promise.resolve();

interface LeaderboardRecord {
    id: string;
    entries: LeaderboardEntry[];
    created_at: number;
    updated_at: number;
}

export const getCachedLeaderboard = async (ownerId: string, year: number) => {
    await cacheMutation;
    return (await getRecord<LeaderboardRecord>(ownerId, STORE, String(year)))?.entries;
};

export const cacheLeaderboard = (ownerId: string, year: number, entries: LeaderboardEntry[]) =>
    (cacheMutation = cacheMutation.then(() =>
        putRecord<LeaderboardRecord>(ownerId, STORE, { id: String(year), entries }),
    ));

export const clearLeaderboardCache = (ownerId: string) =>
    (cacheMutation = cacheMutation.then(() => clearStore(ownerId, STORE)));
