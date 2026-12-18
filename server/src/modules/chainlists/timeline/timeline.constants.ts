import { FORM_RECORD_SELECT } from 'util/formRecord.util';
import { ATTACHMENT_RECORD_SELECT } from 'util/storage.util';
import { encodeSearchCacheTerm } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { STEP_SELECT } from 'modules/pipelines/blueprints/blueprints.constants';
import { INDEPENDENT_FORM_ROWS_SELECT, SETTING_ROWS_SELECT } from 'util/settings.util';

export const MAX_STEP_FILES = 10;
export const MAX_LINK_HOPS = 50;
export const MAX_ROWS_PER_PROJECT_BLUEPRINT = 100_000;

type TimelineListFilters = {
    projectId: string;
    blueprintId: string | undefined;
    order: string;
    visibleBlueprintIds: readonly string[];
    page: number;
};

const timelineFilters = ({ projectId, blueprintId, order, visibleBlueprintIds, page }: TimelineListFilters) =>
    `${projectId}:${blueprintId ?? 'all'}:${order}:${visibleBlueprintIds.join(',')}:${page}`;

export const TIMELINE_OPTIONS_BLUEPRINTS_KEY = 'v1:chainlists:timeline:options:blueprints';
export const TIMELINE_OPTIONS_PROJECTS_KEY = (isWrite: boolean, employeeId: string | null): string =>
    `v1:chainlists:timeline:options:projects:${isWrite ? 'write' : 'read'}:${employeeId}`;
export const TIMELINE_OPTIONS_PROJECTS_PATTERN = 'v1:chainlists:timeline:options:projects:*';
export const TIMELINE_BLUEPRINT_ITEM_KEY = (id: string): string => `v1:chainlists:timeline:item:blueprint:${id}`;
export const TIMELINE_BLUEPRINT_ITEMS_PATTERN = 'v1:chainlists:timeline:item:blueprint:*';
export const TIMELINE_PROJECT_ITEM_KEY = (id: string): string => `v1:chainlists:timeline:item:project:${id}`;
export const TIMELINE_PROJECT_ITEMS_PATTERN = 'v1:chainlists:timeline:item:project:*';
export const TIMELINE_LIST_KEY = (filters: TimelineListFilters): string =>
    `v1:chainlists:timeline:list:${timelineFilters(filters)}`;
export const TIMELINE_SEARCH_KEY = (filters: TimelineListFilters, terms: readonly string[]): string =>
    `v1:chainlists:timeline:search:${timelineFilters(filters)}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
export const TIMELINE_PROJECT_PATTERNS = (projectId: string): string[] => [
    `v1:chainlists:timeline:list:${projectId}:*`,
    `v1:chainlists:timeline:search:${projectId}:*`,
];

export const TIMELINE_ITEM_KEY = (rowId: string): string => `v1:chainlists:timeline:item:row:${rowId}`;
export const TIMELINE_SEARCH_PATTERN = (projectId: string): string => `v1:chainlists:timeline:search:${projectId}:*`;
export const TIMELINE_PATTERN = 'v1:chainlists:timeline:*';
export const TIMELINE_SEARCHES_PATTERN = 'v1:chainlists:timeline:search:*';

export const WORKSPACE_ITEM_PATTERN = (taskId: string): string => `v1:chainlists:workspace:item:${taskId}:*`;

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
