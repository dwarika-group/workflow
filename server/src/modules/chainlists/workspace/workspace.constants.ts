import { encodeSearchCacheTerm } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { SETTING_ROWS_SELECT } from 'util/settings.util';

export const WORKSPACE_LIST_IDS_KEY = (
    blueprintId: string,
    scope: string,
    order: string,
    year: number | null,
): string => `chainlists:workspace:list:${blueprintId}:${scope}:${order}:${year ?? 'all'}:v5`;
export const WORKSPACE_DOER_SEARCH_REVISION_KEY = 'chainlists:workspace:search-doers:revision';

export const WORKSPACE_SEARCH_IDS_KEY = (
    blueprintId: string,
    scope: string,
    order: string,
    year: number | null,
    term: string,
    revision: string,
): string =>
    `chainlists:workspace:search:${blueprintId}:${scope}:${order}:${year ?? 'all'}:${encodeSearchCacheTerm(term)}:${revision}:v5`;

export { REDIS_TTL, PAGE_SIZE };

export const WORKSPACE_TASK_SELECT = {
    id: true,
    step_id: true,
    row_id: true,
    project_id: true,
    blueprint_id: true,
    planned_at: true,
    doer_id: true,
    attachments: true,
    remarks: true,
    step: {
        select: {
            name: true,
            duration: true,
            settings: SETTING_ROWS_SELECT,
        },
    },
    row: { select: { form_data: true, serial_number: true, created_at: true } },
    project: { select: { name: true } },
    blueprint: { select: { name: true } },
};
