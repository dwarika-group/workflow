export const getBuildNumber = (): string => (import.meta.env.VITE_COMMIT_ID ?? '').toUpperCase();
