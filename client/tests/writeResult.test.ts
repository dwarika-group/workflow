import { describe, it, expect } from 'vitest';
import { ApiError, writeResult } from 'services/apiClient';

describe('writeResult', () => {
    it('returns the saved record', () => {
        expect(writeResult({ success: true, data: { id: 'a' }, httpStatus: 200 }, 'Failed')).toEqual({ id: 'a' });
    });

    it('returns null for a delete that answered 204', () => {
        expect(writeResult({ success: true, httpStatus: 204 }, 'Failed')).toBeNull();
    });

    it('returns null when the item no longer exists', () => {
        expect(
            writeResult({ success: false, message: 'Task no longer exists.', httpStatus: 404 }, 'Failed'),
        ).toBeNull();
    });

    it('returns the current record when the change was already done', () => {
        const res = { success: false, message: 'Task is already completed.', data: { id: 'a' }, httpStatus: 409 };
        expect(writeResult(res, 'Failed')).toEqual({ id: 'a' });
    });

    it('returns undefined when the write waits in the offline queue', () => {
        expect(writeResult({ success: false, queued: true }, 'Failed')).toBeUndefined();
    });

    it('throws the server reason for a rule conflict', () => {
        const res = { success: false, message: 'Leave already exists that day.', httpStatus: 409 };
        expect(() => writeResult(res, 'Failed')).toThrow(new ApiError('Leave already exists that day.'));
    });
});
