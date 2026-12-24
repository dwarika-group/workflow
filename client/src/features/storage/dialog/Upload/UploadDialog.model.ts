import { formatStorageBytes, storageUploadProblem } from '@shared/storage-limits';

export const uploadTotal = (files: readonly { size: number }[]): number =>
    files.reduce((sum, { size }) => sum + size, 0);

export const uploadSummary = (files: readonly { name: string; size: number }[]): string => {
    if (!files.length) return '';
    if (files.length === 1) return files[0]!.name;
    return `${files.length} files · ${formatStorageBytes(uploadTotal(files))}`;
};

export const uploadProblem = (files: readonly { size: number }[], left: number): string | null =>
    files.length ? storageUploadProblem(files, left) : null;

export const uploadHelperText = (problem: string | null, left: number): string =>
    problem ?? `${formatStorageBytes(left)} left`;
