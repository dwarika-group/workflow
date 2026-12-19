import type { shapeCreatedTask } from './checklists.view';
import type { RecurringRow } from './repeating/repeating.model';
import type { TaskRecord } from './checklists.cache';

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

export interface CreatedRepeatingTaskItem extends ShapedCreatedTask {
    repeating_id: string;
    frequency: RecurringRow['frequency'];
}

export interface CreateRecurringResult {
    type: 'recurring';
    data: RecurringRow;
    createdTasks: CreatedRepeatingTaskItem[];
    invalidate: { repeating: string };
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
    completed_at: Date;
    record: TaskRecord;
}
export interface PostponeResult {
    assigner_id: string;
    doer_id: string;
    planned_at: Date;
    remarks?: string | null;
    record: TaskRecord;
}
export interface WithdrawResult {
    assigner_id: string;
    doer_id: string;
}
