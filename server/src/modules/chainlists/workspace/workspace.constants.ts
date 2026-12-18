import { FORM_RECORD_SELECT } from 'util/formRecord.util';
import { ATTACHMENT_RECORD_SELECT } from 'util/storage.util';
import { encodeSearchCacheTerm } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { SETTING_ROWS_SELECT } from 'util/settings.util';

export const WORKSPACE_LIST_KEY = (employeeId: string, order: string): string =>
    `v1:chainlists:workspace:list:${employeeId}:${order}`;
export const WORKSPACE_SEARCH_KEY = (employeeId: string, order: string, terms: readonly string[]): string =>
    `v1:chainlists:workspace:search:${employeeId}:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
export const WORKSPACE_ITEM_KEY = (taskId: string, employeeId: string): string =>
    `v1:chainlists:workspace:item:${taskId}:${employeeId}`;

export const WORKSPACE_PATTERN = 'v1:chainlists:workspace:*';
export const WORKSPACE_SEARCHES_PATTERN = 'v1:chainlists:workspace:search:*';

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
