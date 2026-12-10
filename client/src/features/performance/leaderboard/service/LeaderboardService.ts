import { apiCall, ApiEndpoint, throwOnFailure } from 'services/apiClient';

export interface LeaderboardEntry {
    employee_id: string;
    rank: number;
    rankScore: number;
}

export async function listLeaderboard(): Promise<LeaderboardEntry[]> {
    const response = await apiCall<LeaderboardEntry[]>(ApiEndpoint.performance.listLeaderboard);
    if (!response.success || !response.data) throwOnFailure(response, 'Failed to load leaderboard');
    return response.data.map(({ employee_id, rank, rankScore }) => ({ employee_id, rank, rankScore }));
}
