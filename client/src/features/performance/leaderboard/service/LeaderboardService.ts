import { apiCall, ApiEndpoint, throwOnFailure } from 'services/apiClient';

export interface LeaderboardEntry {
    employee_id: string;
    rank: number;
    points: number;
}

export async function listLeaderboard(year: number): Promise<LeaderboardEntry[]> {
    const response = await apiCall<LeaderboardEntry[]>(ApiEndpoint.performance.listLeaderboard, {
        query: { year: String(year) },
    });
    if (!response.success || !response.data) throwOnFailure(response, 'Failed to load leaderboard');
    return response.data.map(({ employee_id, rank, points }) => ({ employee_id, rank, points }));
}
