import type { shapeChecklistDispute, shapeChainlistDispute } from './disputes.view';

export type { EmployeeParam } from 'modules/performance/performance.validation';
export type { Query } from './disputes.validation';

export type ShapedDispute = ReturnType<typeof shapeChecklistDispute> | ReturnType<typeof shapeChainlistDispute>;

export interface DisputesListResult {
    disputes: ShapedDispute[];
    pagination: { current_page: number; total_pages: number; has_next: boolean };
}
