import type { Discredit, DiscreditInput } from 'features/performance/discredit/dialog';
import type { DiscreditItem, DetailItem } from 'features/performance/shared/service/PerformanceService';

export type DiscreditDialogTarget =
    | { mode: 'create'; initialInputs: DiscreditInput[] | null }
    | { mode: 'edit'; editTarget: Discredit; initialInputs: DiscreditInput[] }
    | null;

export interface DiscreditSearchState {
    discredits: DiscreditItem[];
    page: number;
    hasNext: boolean;
}

export interface DetailsState {
    key: string;
    details: DetailItem[];
    page: number;
    hasNext: boolean;
}
