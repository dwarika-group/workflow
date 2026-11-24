import type { DelegatedTasks, ReceivedTasks } from 'features/performance/shared/service/PerformanceService.types';

export type MetricCardProps = { score: number; index?: number } & (
    ({ title: 'Received' } & ReceivedTasks) | ({ title: 'Delegated' } & DelegatedTasks)
);
