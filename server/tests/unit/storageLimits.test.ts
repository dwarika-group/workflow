import { describe, it, expect } from 'vitest';
import {
    STORAGE_MESSAGES,
    formatStorageBytes,
    normalizeStorageAmount,
    storageAmountOptions,
    storageAmountProblem,
    storageLeftMessage,
    storageUploadProblem,
} from 'util/storageLimits';

describe('storage size options', () => {
    it('offers every whole GB from 1 up to the maximum', () => {
        expect(storageAmountOptions(0)).toEqual([1]);
        expect(storageAmountOptions(1)).toEqual([1]);
        expect(storageAmountOptions(3)).toEqual([1, 2, 3]);
        expect(storageAmountOptions(5)).toEqual([1, 2, 3, 4, 5]);
    });

    it('explains why a size is not allowed', () => {
        expect(storageAmountProblem(6, 5)).toBe('Storage cannot exceed 5 GB.');
        expect(storageAmountProblem(0, 10)).toBe(STORAGE_MESSAGES.amount);
        expect(storageAmountProblem(3, 10)).toBeNull();
        expect(storageAmountProblem(5, 5)).toBeNull();
    });

    it('rounds a size down to the nearest option', () => {
        expect(normalizeStorageAmount(7, 23)).toBe(7);
        expect(normalizeStorageAmount(30, 23)).toBe(23);
        expect(normalizeStorageAmount(0, 5)).toBe(1);
    });
});

describe('storage byte labels', () => {
    it('formats bytes with one decimal at most', () => {
        expect(formatStorageBytes(0)).toBe('0 B');
        expect(formatStorageBytes(1023)).toBe('1023 B');
        expect(formatStorageBytes(1536)).toBe('1.5 KB');
        expect(formatStorageBytes(2.15 * 1024 ** 3)).toBe('2.1 GB');
        expect(formatStorageBytes(5 * 1024 ** 3)).toBe('5 GB');
    });

    it('says how much space is left', () => {
        expect(storageLeftMessage(2.15 * 1024 ** 3)).toBe('Only 2.1 GB left.');
        expect(storageLeftMessage(0)).toBe('Storage is full.');
    });

    it('checks a selection against the space left', () => {
        expect(storageUploadProblem([], 100)).toBe(STORAGE_MESSAGES.missing);
        expect(
            storageUploadProblem(
                Array.from({ length: 11 }, () => ({ size: 1 })),
                100,
            ),
        ).toBe(STORAGE_MESSAGES.count);
        expect(storageUploadProblem([{ size: 5 * 1024 ** 3 + 1 }], 10 * 1024 ** 3)).toBe(STORAGE_MESSAGES.size);
        expect(storageUploadProblem([{ size: 5 * 1024 ** 3 }], 10 * 1024 ** 3)).toBeNull();
        expect(STORAGE_MESSAGES.size).toBe('File exceeds the size limit.');
        expect(storageUploadProblem([{ size: 60 }, { size: 50 }], 100)).toBe('Only 100 B left.');
        expect(storageUploadProblem([{ size: 60 }, { size: 40 }], 100)).toBeNull();
    });
});
