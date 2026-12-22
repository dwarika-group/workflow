import { COMMIT_ID } from './env';

export const getBuildNumber = (): string => COMMIT_ID.toUpperCase();
