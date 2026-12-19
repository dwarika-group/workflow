import { apiCall, ApiEndpoint, throwOnFailure } from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';

export interface LeaderboardEntry {
    employee_id: string;
    rank: number;
    rankScore: number;
}

export interface LeaderboardPage {
    entries: LeaderboardEntry[];
    pagination: PaginationMeta;
}

export async function listLeaderboard(page = 1): Promise<LeaderboardPage> {
    const response = await apiCall<LeaderboardPage>(ApiEndpoint.performance.listLeaderboard, {
        query: { page: String(page) },
    });
    if (!response.success || !response.data) throwOnFailure(response, 'Failed to load leaderboard');
    return response.data;
}
