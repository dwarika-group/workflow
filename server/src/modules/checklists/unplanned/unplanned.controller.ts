import { listHandler, searchHandler } from 'modules/checklists/checklists.controller';
import { fetchUnplanned, searchUnplanned } from './unplanned.service';

export const list = listHandler(fetchUnplanned);
export const search = searchHandler(searchUnplanned);
