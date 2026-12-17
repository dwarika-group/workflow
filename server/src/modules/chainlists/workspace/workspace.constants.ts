import { FORM_RECORD_SELECT } from 'util/formRecord.util';
import { ATTACHMENT_RECORD_SELECT } from 'util/storage.util';
import { encodeSearchCacheTerm, SEARCH_CACHE_VERSION } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { SETTING_ROWS_SELECT } from 'util/settings.util';

export const WORKSPACE_REVISION_KEY = 'chainlists:workspace:revision';
export const WORKSPACE_DOER_SEARCH_REVISION_KEY = 'chainlists:search-people:revision';

export const WORKSPACE_LIST_IDS_KEY = (employeeId: string, order: string, revision: string): string =>
    `chainlists:workspace:list:${employeeId}:${order}:${revision}`;
export const WORKSPACE_SEARCH_IDS_KEY = (listKey: string, terms: readonly string[], revision: string): string =>
    `${listKey}:search:${SEARCH_CACHE_VERSION}:${encodeSearchCacheTerm(JSON.stringify(terms))}:${revision}`;

export { REDIS_TTL, PAGE_SIZE };

export const WORKSPACE_TASK_SELECT = {
    id: true,
    step_id: true,
    row_id: true,
    project_id: true,
    blueprint_id: true,
    planned_at: true,
    completed_at: true,
    doer_id: true,
    attachments: ATTACHMENT_RECORD_SELECT,
    remarks: true,
    step: {
        select: {
            name: true,
            duration: true,
            doers: { select: { doer_id: true } },
            settings: SETTING_ROWS_SELECT,
        },
    },
    row: { select: { records: FORM_RECORD_SELECT, serial_number: true, created_at: true } },
    project: { select: { name: true } },
    blueprint: { select: { name: true } },
};
