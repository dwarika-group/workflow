import { describe, it, expect } from 'vitest';
import { throwOnFailure, ServerValidationError } from 'services/apiClient';

describe('throwOnFailure', () => {
    it('throws a ServerValidationError carrying field errors for a 422 response', () => {
        const res = {
            success: false,
            message: 'Validation failed',
            httpStatus: 422,
            error: { name: ['Name is required'], phone: ['Phone is invalid'] },
        };

        let caught: unknown;
        try {
            throwOnFailure(res, 'fallback message');
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeInstanceOf(ServerValidationError);
        expect((caught as ServerValidationError).fieldErrors).toEqual({
            name: ['Name is required'],
            phone: ['Phone is invalid'],
        });
        expect((caught as Error).message).toBe('Validation failed');
    });

    it('throws a plain Error with the fallback message for a non-422 failure without a message', () => {
        const res = { success: false, httpStatus: 500 };

        let caught: unknown;
        try {
            throwOnFailure(res, 'fallback message');
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeInstanceOf(Error);
        expect(caught).not.toBeInstanceOf(ServerValidationError);
        expect((caught as Error).message).toBe('fallback message');
    });
});
