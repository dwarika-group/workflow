import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';

export const PROJECT_IDS_KEY = 'pipelines:projects:list';
export const PROJECT_KEY = (id: string): string => `pipelines:project:${id}`;
export const PROJECT_SEARCH_IDS_KEY = (term: string, order: string, year: number | null): string =>
    `pipelines:project:search:${order}:${year ?? 'all'}:${encodeURIComponent(term)}`;
export const PROJECT_SEARCH_ALL_PATTERN = 'pipelines:project:search:*';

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
        select: { blueprint_id: true, name: true, status: true, password: true },
    },
    created_at: true,
    updated_at: true,
    doer_mode: true,
    doer_list: { select: { doer_id: true } },
};
