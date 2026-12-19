import type { Discredit, DiscreditInput } from 'features/performance/discredit/dialog';
import type { DiscreditItem, DisputeItem } from 'features/performance/shared/service/PerformanceService';

export type DiscreditDialogInstance = (
    | { mode: 'create'; initialInputs: DiscreditInput[] | null }
    | { mode: 'edit'; editTarget: Discredit; initialInputs: DiscreditInput[] }
) & { employeeId: string; forceEnable: boolean; serverErrors?: Record<string, string[]> };

export interface DiscreditSearchState {
    discredits: DiscreditItem[];
    page: number;
    hasNext: boolean;
}

export interface DisputesState {
    key: string;
    disputes: DisputeItem[];
    page: number;
    hasNext: boolean;
}
