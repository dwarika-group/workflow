import { REDIS_TTL } from 'config/cache.config';
import { INDEPENDENT_FORM_ROWS_SELECT, SETTING_ROWS_SELECT } from 'util/settings.util';
import { STEP_RECORD_SELECT } from 'util/stepRecord.util';

export const MAX_BLUEPRINTS = 100;
export const MAX_STEPS_PER_BLUEPRINT = 100;
export const MAX_FORM_FIELDS = 10;
export const LABEL_MAX_CHARS = 25;
export const HINT_MAX_CHARS = 100;
export const FORM_TEXT_MAX_CHARS = 100;
export const REGEX_MAX_CHARS = 300;
export const OPTION_MAX_CHARS = 25;
export const MAX_FORMULA_FIELDS = 10;
export const FORMULA_LABEL_MAX_CHARS = 25;
export const FORMULA_MAX_CHARS = 300;

export const UTILITY_STEP_FIXED_FIELDS = {
    duration: 0,
    setting_async_mode: true,
    setting_inherit_time: false,
    setting_examine_timetable: false,
    setting_notify_doers: false,
    setting_choose_doer: false,
    setting_record_location: false,
    setting_additional_duration: false,
    setting_yes_action: 'CONTINUE_NEXT',
    setting_no_action: 'STOP',
    setting_skip_action: 'CONTINUE_NEXT',
} as const;

export const BLUEPRINTS_LIST_KEY = 'pipelines:blueprints:list:v6';
export const BLUEPRINTS_LIST_REVISION_KEY = 'pipelines:blueprints:list:revision';

export { REDIS_TTL };

export const STEP_SELECT = {
    id: true,
    blueprint_id: true,
    position: true,
    doers: { select: { doer_id: true } },
    name: true,
    type: true,
    color: true,
    duration: true,
    settings: SETTING_ROWS_SELECT,
    records: STEP_RECORD_SELECT,
    link_blueprint_id: true,
    link_blueprint: { select: { id: true, name: true } },
    created_at: true,
    updated_at: true,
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
        select: {
            blueprint: { select: { id: true, name: true } },
            settings: INDEPENDENT_FORM_ROWS_SELECT,
            records: STEP_RECORD_SELECT,
        },
    },
    _count: { select: { projects: true } },
};
