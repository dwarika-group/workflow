import { PAGE_SIZE } from 'config/cache.config';
import { SETTING_ROWS_SELECT } from 'util/settings.util';

export { PAGE_SIZE };

export const REPEATING_LIST_KEY = 'pipelines:repeating:list:v7';
export const REPEATING_LIST_REVISION_KEY = 'pipelines:repeating:list:revision';

export const REPEATING_SELECT = {
    id: true,
    blueprint_id: true,
    blueprint: { select: { id: true, name: true, steps: { select: { doers: { select: { doer_id: true } } } } } },
    project_id: true,
    project: { select: { id: true, name: true } },
    name: true,
    frequency: true,
    starts_at: true,
    created_at: true,
};

export const SPAWN_STEP_SELECT = {
    id: true,
    position: true,
    name: true,
    type: true,
    duration: true,
    settings: SETTING_ROWS_SELECT,
    link_blueprint_id: true,
    doers: { select: { doer_id: true } },
};
