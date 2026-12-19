import { clearStore, mergeRecords, reconcileRecords, updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { LeaderboardEntry } from './LeaderboardService';

export const LEADERBOARD_STORE: IndexedDbStore = 'ListPerformanceLeaderboard';

export interface StoredLeaderboardEntry extends LeaderboardEntry {
    id: string;
    created_at: number;
    updated_at: number;
}

const toStored = (entries: LeaderboardEntry[]) => entries.map((entry) => ({ ...entry, id: entry.employee_id }));

export const storeLeaderboard = (ownerId: string, entries: LeaderboardEntry[]) =>
    reconcileRecords<StoredLeaderboardEntry>(ownerId, LEADERBOARD_STORE, toStored(entries));

export const mergeLeaderboard = (ownerId: string, entries: LeaderboardEntry[]) =>
    mergeRecords<StoredLeaderboardEntry>(ownerId, LEADERBOARD_STORE, toStored(entries));

export const removeLeaderboardEntry = (ownerId: string, employeeId: string) =>
    updateStoredList<StoredLeaderboardEntry>(ownerId, LEADERBOARD_STORE, (entries) =>
        entries.filter((entry) => entry.employee_id !== employeeId),
    );

export const clearLeaderboard = (ownerId: string) => clearStore(ownerId, LEADERBOARD_STORE);

export const orderLeaderboard = (entries: readonly LeaderboardEntry[]): LeaderboardEntry[] =>
    [...entries]
        .sort((a, b) => a.rank - b.rank || b.rankScore - a.rankScore || a.employee_id.localeCompare(b.employee_id))
        .map(({ employee_id, rank, rankScore }) => ({ employee_id, rank, rankScore }));
