import type { shapeUnplanned } from './unplanned.view';
import type { TaskListResult } from 'modules/checklists/checklists.types';

export type { ListQuery, SearchQuery } from 'modules/checklists/checklists.validation';

export type ShapedUnplanned = ReturnType<typeof shapeUnplanned>;

export type UnplannedListResult = TaskListResult<ShapedUnplanned>;
export type UnplannedSearchResult = TaskListResult<ShapedUnplanned>;
