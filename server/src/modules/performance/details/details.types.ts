import type { shapeChecklistDetail, shapeChainlistDetail } from './details.view';

export type { EmployeeParam } from 'modules/performance/performance.validation';
export type { Query } from './details.validation';

export type ShapedDetail = ReturnType<typeof shapeChecklistDetail> | ReturnType<typeof shapeChainlistDetail>;

export interface DetailsListResult {
    details: ShapedDetail[];
    pagination: { current_page: number; total_pages: number; has_next: boolean };
}
