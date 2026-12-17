import { FORM_RECORD_SELECT } from 'util/formRecord.util';
import { ATTACHMENT_RECORD_SELECT } from 'util/storage.util';
import { encodeSearchCacheTerm, SEARCH_CACHE_VERSION } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { STEP_SELECT } from 'modules/pipelines/blueprints/blueprints.constants';
import { INDEPENDENT_FORM_ROWS_SELECT, SETTING_ROWS_SELECT } from 'util/settings.util';

export const MAX_STEP_FILES = 10;
export const MAX_LINK_HOPS = 50;
export const MAX_ROWS_PER_PROJECT_BLUEPRINT = 100_000;

export const BLUEPRINTS_LIST_KEY = 'chainlists:list:v6';

export const TIMELINE_BLUEPRINT_REVISION_KEY = 'chainlists:timeline:blueprints:revision';
export const TIMELINE_PROJECT_REVISION_KEY = (projectId: string): string => `chainlists:timeline:${projectId}:revision`;
export const TIMELINE_LIST_KEY = (
    projectId: string,
    blueprintId: string | undefined,
    order: string,
    visibleBlueprintIds: readonly string[],
    page: number,
    blueprintRevision: string,
    projectRevision: string,
): string =>
    `chainlists:timeline:${projectId}:list:v5:${blueprintId ?? 'all'}:${order}:${visibleBlueprintIds.join(',')}:${page}:${blueprintRevision}:${projectRevision}`;

export const TIMELINE_SEARCH_KEY = (listKey: string, terms: readonly string[], peopleRevision: string): string =>
    `${listKey}:search:${SEARCH_CACHE_VERSION}:${peopleRevision}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
export const TIMELINE_LIST_TTL = 60;

export const PUBLIC_FORM_PROJECTS_REVISION_KEY = 'chainlists:form:projects:revision:v2';
export const PUBLIC_FORM_METADATA_KEY = (
    projectId: string,
    blueprintId: string,
    projectRevision: string,
    blueprintRevision: string,
): string => `chainlists:form:project:${projectId}:metadata:${blueprintId}:${projectRevision}:${blueprintRevision}`;

export const PUBLIC_FORM_DEFINITION_KEY = (blueprintId: string, revision: string): string =>
    `chainlists:form:${blueprintId}:definition:${revision}`;

export const WORKSPACE_TASK_KEY = (id: string): string => `chainlists:workspace:task:${id}:v10`;

export { REDIS_TTL, PAGE_SIZE };

export const CHAIN_STEP_SELECT = {
    id: true,
    position: true,
    name: true,
    type: true,
    duration: true,
    settings: SETTING_ROWS_SELECT,
    link_blueprint_id: true,
    doers: { select: { doer_id: true } },
};

export const BLUEPRINT_SELECT = {
    id: true,
    name: true,
    description: true,
    form: true,
    created_at: true,
    updated_at: true,
    steps: { select: STEP_SELECT, orderBy: { position: 'asc' as const } },
    linked_by_steps: {
        select: { blueprint: { select: { id: true, name: true } }, settings: INDEPENDENT_FORM_ROWS_SELECT },
    },
    _count: { select: { projects: true } },
};

export const PROJECT_SELECT = {
    id: true,
    blueprint_id: true,
    blueprint: { select: { id: true, name: true } },
    name: true,
    start_number: true,
    doer_mode: true,
    doer_list: { select: { doer_id: true } },
    form_settings: {
        select: {
            blueprint_id: true,
            name: true,
            status: true,
            password: true,
            serial_number_limit: true,
            date_limit: true,
        },
    },
    created_at: true,
    updated_at: true,
};

export const TASK_SELECT = {
    id: true,
    step_id: true,
    blueprint_id: true,
    planned_at: true,
    completed_at: true,
    cancelled_at: true,
    attachments: ATTACHMENT_RECORD_SELECT,
    remarks: true,
    link: { select: { serial_number: true, records: FORM_RECORD_SELECT } },
    doer_id: true,
    linked_row: { select: { id: true } },
};

export const ROW_SELECT = {
    project: { select: { name: true, blueprint: { select: { name: true } } } },
    blueprint: { select: { name: true } },
    id: true,
    project_id: true,
    blueprint_id: true,
    records: FORM_RECORD_SELECT,
    serial_number: true,
    created_at: true,
    tasks: { select: TASK_SELECT, orderBy: { step: { position: 'asc' as const } } },
};
