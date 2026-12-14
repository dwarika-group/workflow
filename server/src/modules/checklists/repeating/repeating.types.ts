import type { shapeRepeatingTask, shapeBlueprint } from './repeating.view';
import type { TaskListResult } from 'modules/checklists/checklists.types';

export type { ListQuery, SearchQuery } from 'modules/checklists/checklists.validation';
export type { RepeatingParam } from './repeating.validation';

export type ShapedRepeating = ReturnType<typeof shapeRepeatingTask>;
export type ShapedBlueprint = ReturnType<typeof shapeBlueprint>;

export type RepeatingListResult = TaskListResult<ShapedRepeating>;
export type RepeatingSearchResult = TaskListResult<ShapedRepeating>;
export interface DiscontinueResult {
    repeating_id: string;
    doer_id: string;
}
export type BlueprintListResult = Partial<Record<ShapedBlueprint['frequency'], ShapedBlueprint[]>>;
