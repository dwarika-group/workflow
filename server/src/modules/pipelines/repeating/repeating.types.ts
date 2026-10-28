import type { ShapedNewRow } from 'modules/chainlists/timeline/timeline.types';
import type { shapeRepeating } from './repeating.view';

export type {
    RepeatingParam,
    RepeatingCreateBody,
    RepeatingListQuery,
    RepeatingLimitCheckQuery,
    RepeatingSearchQuery,
} from './repeating.validation';

export type ShapedRepeating = ReturnType<typeof shapeRepeating>;

interface Pagination {
    current_page: number;
    total_pages: number;
    has_next: boolean;
}

export interface RepeatingListResult {
    repeating: ShapedRepeating[];
    pagination: Pagination;
}
export interface RepeatingLimitResult {
    limit_reached: boolean;
}

export interface CreateRepeatingResult {
    repeating: ShapedRepeating;
    rowEvents: ShapedNewRow[];
    newRowEvents: ShapedNewRow[];
}
