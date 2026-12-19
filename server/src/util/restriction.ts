export const Restriction = {
    QUOTA_EXHAUSTED: 'QUOTA_EXHAUSTED',
    CLOCK_SKEWED: 'CLOCK_SKEWED',
    SERVER_DOWN: 'SERVER_DOWN',
    INTERNET_DOWN: 'INTERNET_DOWN',
    BUILD_OUTDATED: 'BUILD_OUTDATED',
} as const;

export type Restriction = (typeof Restriction)[keyof typeof Restriction];
