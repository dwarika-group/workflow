import type { shapeCreatedTask } from './checklists.view';
import type { RecurringRow } from './repeating/repeating.model';

export type { TaskParam, ListQuery, SearchQuery, CreateItem, CreateBody, PostponeBody } from './checklists.validation';

export type ShapedCreatedTask = ReturnType<typeof shapeCreatedTask>;

export interface Pagination {
    current_page: number;
    total_pages: number;
    has_next: boolean;
}

export interface TaskListResult<Shaped> {
    tasks: Shaped[];
    pagination: Pagination;
}

export interface TodayTaskItem {
    id: string;
    repeating_id: string;
    frequency: RecurringRow['frequency'];
    name: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    planned_at: Date;
    assigner_id: string;
    doer_id: string;
}

export interface CreateRecurringResult {
    type: 'recurring';
    data: RecurringRow;
    todayTasks: TodayTaskItem[];
    invalidate: { repeating: string; blueprint: { doer: string; frequency: RecurringRow['frequency'] } };
    analyzeDoerId: string | null;
}

export interface CreateTaskResult {
    type: 'task';
    data: ShapedCreatedTask;
    invalidate: { unplanned: string; delegated: string | null; employees: string[] };
    analyzeDoerId: string;
}

export type CreateOneResult = CreateRecurringResult | CreateTaskResult;

export interface CreateResult {
    results: CreateOneResult[];
    analyzeEmployeeIds: string[];
}

export interface CompleteResult {
    assigner_id: string;
    doer_id: string;
    isSelf: boolean;
}
export interface PostponeResult {
    assigner_id: string;
    doer_id: string;
    planned_at: Date;
}
export interface WithdrawResult {
    assigner_id: string;
    doer_id: string;
}
