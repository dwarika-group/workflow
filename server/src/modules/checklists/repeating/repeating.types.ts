import type { shapeCreatedTask } from 'modules/checklists/checklists.view';
import type { shapeRepeatingTask, shapeBlueprint } from './repeating.view';
import type { TaskListResult } from 'modules/checklists/checklists.types';

export type { ListQuery, SearchQuery } from 'modules/checklists/checklists.validation';
export type { RepeatingParam, BlueprintQuery } from './repeating.validation';

export type ShapedRepeating = ReturnType<typeof shapeRepeatingTask>;
export type ShapedBlueprint = ReturnType<typeof shapeBlueprint>;

export type RepeatingListResult = TaskListResult<ShapedRepeating>;
export type RepeatingSearchResult = TaskListResult<ShapedRepeating>;
export interface DiscontinueResult {
    repeating_id: string;
    doer_id: string;
    overdue: ReturnType<typeof shapeCreatedTask>[];
}
export interface BlueprintListResult {
    rules: ShapedBlueprint[];
}
