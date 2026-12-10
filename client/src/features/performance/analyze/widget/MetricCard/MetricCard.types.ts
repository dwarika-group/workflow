import type { TaskCheckpoints } from 'features/performance/shared/service/PerformanceService.types';

export type MetricCardProps = TaskCheckpoints & { title: 'Received' | 'Delegated'; index?: number };
