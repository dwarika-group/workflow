import type { CacheAsideListResult } from 'util/list.util';
import type { shapeDiscredit } from './discredits.view';

export type {
    EmployeeParam,
    DiscreditParam,
    ListQuery,
    CreateItem,
    CreateBody,
    ModifyBody,
    SearchQuery,
} from './discredits.validation';

export type ShapedDiscredit = ReturnType<typeof shapeDiscredit>;

export interface DiscreditListResult {
    discredits: ShapedDiscredit[];
    pagination: CacheAsideListResult<ShapedDiscredit>['pagination'];
}

export interface WithdrawResult {
    employee_id: string;
}
