import type { CacheAsideListResult } from 'util/list.util';
import type { shapeBroadcast } from './broadcasts.view';

export type { BroadcastParam, ListQuery, CreateBody, SearchQuery } from './broadcasts.validation';

export type ShapedBroadcast = ReturnType<typeof shapeBroadcast>;

export interface BroadcastListResult {
    broadcasts: ShapedBroadcast[];
    pagination: CacheAsideListResult<ShapedBroadcast>['pagination'];
}
