import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';

export const PROJECT_LIST_REVISION_KEY = 'pipelines:projects:list:revision:v4';
export const PROJECT_LIST_KEY = (revision: string): string => `pipelines:projects:list:forms:${revision}`;

export { REDIS_TTL, PAGE_SIZE };

export const PROJECT_SELECT = {
    id: true,
    blueprint_id: true,
    blueprint: {
        select: {
            id: true,
            name: true,
            steps: { select: { doers: { select: { doer_id: true } } } },
        },
    },
    name: true,
    start_number: true,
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
    doer_mode: true,
    doer_list: { select: { doer_id: true } },
};
