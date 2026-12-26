import { FILE_COUNT_MESSAGE, FILE_REQUIRED_MESSAGE, FILE_SIZE_MESSAGE, FILE_TYPE_MESSAGE } from './uploadLimits';

export const DEVICE_SCREENSAVER_MAX = 10;
export const DEVICE_SCREENSAVER_NAME_MAX = 50;
export const DEVICE_SCREENSAVER_SIZE_MAX = 300 * 1024 * 1024;
export const DEVICE_SCREENSAVER_WIDTH = 1080;
export const DEVICE_SCREENSAVER_HEIGHT = 1920;
export const DEVICE_SCREENSAVER_TYPE = 'video/mp4';
export const DEVICE_SCREENSAVER_FILE = /^\d{26}\.mp4$/;

export const SCREENSAVER_MESSAGES = {
    limit: FILE_COUNT_MESSAGE,
    name: 'Please enter a name.',
    file: FILE_REQUIRED_MESSAGE,
    missingFile: FILE_REQUIRED_MESSAGE,
    type: FILE_TYPE_MESSAGE,
    size: FILE_SIZE_MESSAGE,
    dimensions: `Screensaver must be ${DEVICE_SCREENSAVER_WIDTH}x${DEVICE_SCREENSAVER_HEIGHT}.`,
    unreadable: 'Screensaver could not be read.',
} as const;

export interface ScreensaverRowState {
    name: string;
    hasFile: boolean;
}

export interface ScreensaverRowProblem {
    name: boolean;
    file: boolean;
}

export const screensaverNameValid = (name: string): boolean => {
    const trimmed = name.trim();
    return trimmed.length >= 1 && trimmed.length <= DEVICE_SCREENSAVER_NAME_MAX;
};

export const screensaverFileProblem = (file: { type: string; size: number }): string | null => {
    if (file.type !== DEVICE_SCREENSAVER_TYPE) return SCREENSAVER_MESSAGES.type;
    if (file.size > DEVICE_SCREENSAVER_SIZE_MAX) return SCREENSAVER_MESSAGES.size;
    return null;
};

export const screensaverDimensionProblem = (width: number, height: number): string | null =>
    width === DEVICE_SCREENSAVER_WIDTH && height === DEVICE_SCREENSAVER_HEIGHT ? null : SCREENSAVER_MESSAGES.dimensions;

export const canAddScreensaver = (count: number): boolean => count < DEVICE_SCREENSAVER_MAX;

const isBlankRow = ({ name, hasFile }: ScreensaverRowState): boolean => !name.trim() && !hasFile;

export const isLoneBlankScreensaver = (rows: readonly ScreensaverRowState[]): boolean =>
    rows.length === 1 && isBlankRow(rows[0]!);

export const screensaverRowProblems = (rows: readonly ScreensaverRowState[]): ScreensaverRowProblem[] =>
    isLoneBlankScreensaver(rows)
        ? [{ name: false, file: false }]
        : rows.map(({ name, hasFile }) => ({ name: !screensaverNameValid(name), file: !hasFile }));

export const isScreensaverRowRequired = (rows: readonly ScreensaverRowState[], index: number): boolean => {
    const problem = screensaverRowProblems(rows)[index];
    return !!problem && (problem.name || problem.file);
};

export const screensaverRowsIncomplete = (rows: readonly ScreensaverRowState[]): boolean[] =>
    screensaverRowProblems(rows).map(({ name, file }) => name || file);

export const screensaverRowsToSave = <T extends ScreensaverRowState>(rows: readonly T[]): T[] =>
    isLoneBlankScreensaver(rows) ? [] : [...rows];
