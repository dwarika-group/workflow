import type { shapeDelegated } from './delegated.view';
import type { TaskListResult } from 'modules/checklists/checklists.types';
import type { ShapedUnplanned } from 'modules/checklists/unplanned/unplanned.types';
import type { TaskRecord } from 'modules/checklists/checklists.cache';

export type { TaskParam, ListQuery, SearchQuery } from 'modules/checklists/checklists.validation';

export type ShapedDelegated = ReturnType<typeof shapeDelegated>;

export type DelegatedListResult = TaskListResult<ShapedDelegated>;
export type DelegatedSearchResult = TaskListResult<ShapedDelegated>;
export interface VerifyResult {
    completed_at: Date;
    verified_at: Date;
    assigner_id: string;
    doer_id: string;
    record: TaskRecord;
}
export interface RevisionResult {
    assigner_id: string;
    doer_id: string;
    task: ShapedUnplanned;
    remarks: string | null;
    record: TaskRecord;
}
