import { readClientEnv } from './env.rules';

export const {
    APP_NAME,
    APP_KEY,
    API_URL,
    ORG_NAME,
    ORG_TYPE,
    TIMEZONE,
    COUNTRY_CODE,
    TOAST_TTL,
    TIMELINE_TABS,
    PAGINATION_MAX,
    CLOUD_STORAGE_MAX,
    LS_KEY,
    FEEDBACK_FORM,
    COMMIT_ID,
} = readClientEnv({
    ...import.meta.env,
    VITE_FEEDBACK_FORM: import.meta.env.VITE_FEEDBACK_FORM,
    VITE_COMMIT_ID: import.meta.env.VITE_COMMIT_ID,
});
