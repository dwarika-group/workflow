export const STORAGE_GB = 1024 ** 3;
export const STORAGE_AMOUNT_STEP = 5;
export const STORAGE_FILES_MAX = 10;
export const STORAGE_FILE_SIZE_MAX = STORAGE_GB;
export const STORAGE_NAME_MAX = 100;

const UNITS = ['B', 'KB', 'MB', 'GB'] as const;

export const formatStorageBytes = (bytes: number): string => {
    let value = Math.max(bytes, 0);
    let unit = 0;
    while (value >= 1024 && unit < UNITS.length - 1) {
        value /= 1024;
        unit += 1;
    }
    const rounded = unit === 0 ? Math.round(value) : Math.floor(value * 10) / 10;
    return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} ${UNITS[unit]}`;
};

export const STORAGE_MESSAGES = {
    missing: 'Please choose a file.',
    count: `Up to ${STORAGE_FILES_MAX} files can be uploaded at once.`,
    size: `File exceeds ${formatStorageBytes(STORAGE_FILE_SIZE_MAX)}.`,
    full: 'Storage is full.',
    amount: `Storage must be 1 GB or a multiple of ${STORAGE_AMOUNT_STEP} GB.`,
} as const;

export const storageBytes = (gb: number): number => gb * STORAGE_GB;

export const storageAmountOptions = (max: number): number[] => [
    1,
    ...Array.from({ length: Math.floor(max / STORAGE_AMOUNT_STEP) }, (_, index) => (index + 1) * STORAGE_AMOUNT_STEP),
];

export const storageAmountProblem = (amount: number, max: number): string | null => {
    if (amount > max) return `Storage cannot exceed ${max} GB.`;
    return storageAmountOptions(max).includes(amount) ? null : STORAGE_MESSAGES.amount;
};

export const normalizeStorageAmount = (amount: number, max: number): number => {
    const options = storageAmountOptions(max);
    if (options.includes(amount)) return amount;
    return [...options].reverse().find((option) => option <= amount) ?? options[0]!;
};

export const storageLeftMessage = (left: number): string =>
    left > 0 ? `Only ${formatStorageBytes(left)} left.` : STORAGE_MESSAGES.full;

export const storageUploadProblem = (files: readonly { size: number }[], left: number): string | null => {
    if (!files.length) return STORAGE_MESSAGES.missing;
    if (files.length > STORAGE_FILES_MAX) return STORAGE_MESSAGES.count;
    if (files.some(({ size }) => size > STORAGE_FILE_SIZE_MAX)) return STORAGE_MESSAGES.size;
    const total = files.reduce((sum, { size }) => sum + size, 0);
    return total > left ? storageLeftMessage(left) : null;
};
