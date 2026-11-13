import { describe, it, expect, vi } from 'vitest';
import { ApiError, ServerValidationError, failureMessage, throwOnFailure } from 'services/apiClient';
import { DuplicateFieldError } from 'services/EmployeeService';
import { TimelineUnavailableError } from 'features/chainlists/shared/service/ChainlistTimelineService';

vi.mock('providers/AuthProvider', () => ({ mapPermissions: (permissions: unknown) => permissions }));

const FALLBACK = 'Failed to update holiday';

const thrownBy = (run: () => void): unknown => {
    try {
        run();
    } catch (e) {
        return e;
    }
    return null;
};

describe('failure toast message', () => {
    it('shows the reason the server gave', () => {
        const error = thrownBy(() =>
            throwOnFailure({ success: false, httpStatus: 409, message: 'No upcoming holiday dates.' }, FALLBACK),
        );

        expect(error).toBeInstanceOf(ApiError);
        expect(failureMessage(error, FALLBACK)).toBe('No upcoming holiday dates.');
    });

    it('shows the reason of a refused form and of server errors raised by services', () => {
        const refused = thrownBy(() =>
            throwOnFailure(
                {
                    success: false,
                    httpStatus: 422,
                    message: 'Note is too long.',
                    error: { note: ['Note is too long.'] },
                },
                FALLBACK,
            ),
        );

        expect(refused).toBeInstanceOf(ServerValidationError);
        expect(failureMessage(refused, FALLBACK)).toBe('Note is too long.');
        expect(failureMessage(new DuplicateFieldError(['phone']), FALLBACK)).toBe('Values already in use.');
        expect(failureMessage(new TimelineUnavailableError('Project could not be found.'), FALLBACK)).toBe(
            'Project could not be found.',
        );
    });

    it('uses the fallback when the server sent no reason', () => {
        const error = thrownBy(() => throwOnFailure({ success: false, httpStatus: 500 }, FALLBACK));

        expect(failureMessage(error, FALLBACK)).toBe(FALLBACK);
    });

    it('shows reasons the app raises itself', () => {
        expect(failureMessage(new Error('File is not valid JSON.'), FALLBACK)).toBe('File is not valid JSON.');
    });

    it('hides runtime and browser errors behind the fallback', () => {
        expect(failureMessage(new TypeError("Cannot read properties of undefined (reading 'id')"), FALLBACK)).toBe(
            FALLBACK,
        );
        expect(failureMessage(new DOMException('User cancelled the requestDevice() chooser.'), FALLBACK)).toBe(
            FALLBACK,
        );
        expect(failureMessage('offline', FALLBACK)).toBe(FALLBACK);
        expect(failureMessage(undefined, FALLBACK)).toBe(FALLBACK);
    });
});
