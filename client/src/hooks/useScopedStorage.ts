import { useMemo } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { STORAGE_KEY_PREFIX, safeGet, safeSet, safeRemove, type ScopedKey } from './useLocalStorage';

export function useScopedStorage() {
    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;

    return useMemo(
        () => ({
            get: (key: ScopedKey, defaultValue: string) =>
                employeeId ? safeGet(`${STORAGE_KEY_PREFIX}:${employeeId}:${key}`, defaultValue) : defaultValue,
            set: (key: ScopedKey, value: string) => {
                if (employeeId) safeSet(`${STORAGE_KEY_PREFIX}:${employeeId}:${key}`, value);
            },
            remove: (key: ScopedKey) => {
                if (employeeId) safeRemove(`${STORAGE_KEY_PREFIX}:${employeeId}:${key}`);
            },
        }),
        [employeeId],
    );
}
