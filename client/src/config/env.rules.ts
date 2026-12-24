type EnvSource = Record<string, string | boolean | undefined>;

export function readClientEnv(source: EnvSource) {
    const text = (name: string): string => String(source[name] ?? '').trim();

    const fail = (name: string, rule: string): never => {
        throw new Error(`${name} ${rule}`);
    };

    const required = (name: string): string => text(name) || fail(name, 'is required.');

    const integer = (name: string, min: number): number => {
        const value = Number(required(name));
        return Number.isSafeInteger(value) && value >= min
            ? value
            : fail(name, `must be a whole number of at least ${min}.`);
    };

    const timeZone = (name: string): string => {
        const value = required(name);
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: value });
            return value;
        } catch {
            return fail(name, 'must be a valid time zone.');
        }
    };

    const dialCode = (name: string): string => {
        const value = required(name);
        return /^\+\d{1,4}$/.test(value) ? value : fail(name, 'must look like +91.');
    };

    return {
        APP_NAME: required('VITE_APP_NAME'),
        APP_KEY: required('VITE_APP_KEY'),
        API_URL: text('VITE_API_URL'),
        ORG_NAME: required('VITE_ORG_NAME'),
        ORG_TYPE: required('VITE_ORG_TYPE'),
        TIMEZONE: timeZone('VITE_TIMEZONE'),
        COUNTRY_CODE: dialCode('VITE_COUNTRY_CODE'),
        TOAST_TTL: integer('VITE_TOAST_TTL', 1),
        TIMELINE_TABS: integer('VITE_TIMELINE_TABS', 1),
        PAGINATION_MAX: integer('VITE_PAGINATION_MAX', 1),
        CLOUD_STORAGE_MAX: integer('VITE_CLOUD_STORAGE_MAX', 1),
        LS_KEY: required('VITE_LS_KEY'),
        FEEDBACK_FORM: text('VITE_FEEDBACK_FORM'),
        COMMIT_ID: text('VITE_COMMIT_ID'),
    };
}
