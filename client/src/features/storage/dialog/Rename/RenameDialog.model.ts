import { STORAGE_NAME_MAX } from '@shared/storage-limits';

export const NAME_MIN_CHARS = 1;
export const NAME_MAX_CHARS = STORAGE_NAME_MAX;

export const isValidFileName = (name: string): boolean =>
    name.trim().length >= NAME_MIN_CHARS && name.trim().length <= NAME_MAX_CHARS;
