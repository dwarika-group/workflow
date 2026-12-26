import { useMemo } from 'react';
import { STORAGE_KEY_PREFIX } from 'config/storage';

export { STORAGE_KEY_PREFIX };

const localRegistry = {
    auth: {
        account: null,
        pin: null,
        restrict: null,
    },
} as const;

const scopedRegistry = {
    drawer: {
        note: {
            text: null,
            draft: null,
            alignment: null,
            toggle: null,
        },
        main: {
            toggle: null,
        },
        module: null,
    },
    tab: {
        attendance: null,
        broadcast: null,
        storage: null,
        timetable: null,
        checklist: null,
        performance: null,
        employee: null,
        chainlist: null,
        pipeline: null,
        guidebooks: null,
    },
    dialog: {
        device: null,
        range: null,
        performance: { from: null, employee: null },
        attendance: { employee: null, month: null, year: null },
    },
} as const;

type LocalRegistry = typeof localRegistry;
type ScopedRegistry = typeof scopedRegistry;

type StorageKeyIds<T> = { [K in keyof T]: T[K] extends null ? string : StorageKeyIds<T[K]> };

function buildStorageKeys<T extends object>(tree: T, prefix: string): StorageKeyIds<T> {
    const ids = {} as Record<string, unknown>;
    for (const key of Object.keys(tree)) {
        const value = (tree as Record<string, unknown>)[key];
        const id = prefix ? `${prefix}:${key}` : key;
        ids[key] = value === null ? id : buildStorageKeys(value as object, id);
    }
    return ids as StorageKeyIds<T>;
}

function collectLeafValues(tree: object): string[] {
    const out: string[] = [];
    for (const value of Object.values(tree)) {
        if (typeof value === 'string') out.push(value);
        else out.push(...collectLeafValues(value as object));
    }
    return out;
}

type DeepLeafValues<T> = T extends string ? T : { [K in keyof T]: DeepLeafValues<T[K]> }[keyof T];

export const LocalKey = buildStorageKeys(localRegistry, '') as StorageKeyIds<LocalRegistry>;
export type LocalKey = DeepLeafValues<StorageKeyIds<LocalRegistry>>;
const ALL_LOCAL_KEYS = collectLeafValues(LocalKey);

export const ScopedKey = buildStorageKeys(scopedRegistry, '') as StorageKeyIds<ScopedRegistry>;
export type ScopedKey = DeepLeafValues<StorageKeyIds<ScopedRegistry>>;

export function safeGet(key: string, defaultValue: string): string {
    try {
        return localStorage.getItem(key) ?? defaultValue;
    } catch {
        return defaultValue;
    }
}

export function safeSet(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch {
        return;
    }
}

export function safeRemove(key: string): void {
    try {
        localStorage.removeItem(key);
    } catch {
        return;
    }
}

export function useLocalStorage() {
    return useMemo(
        () => ({
            get: (key: LocalKey, defaultValue: string) => safeGet(`${STORAGE_KEY_PREFIX}:${key}`, defaultValue),
            set: (key: LocalKey, value: string) => safeSet(`${STORAGE_KEY_PREFIX}:${key}`, value),
            remove: (key: LocalKey) => safeRemove(`${STORAGE_KEY_PREFIX}:${key}`),
            clear: (keep: readonly LocalKey[] = []) => {
                try {
                    ALL_LOCAL_KEYS.filter((key) => !keep.includes(key as LocalKey)).forEach((key) =>
                        localStorage.removeItem(`${STORAGE_KEY_PREFIX}:${key}`),
                    );
                } catch {
                    return;
                }
            },
        }),
        [],
    );
}
