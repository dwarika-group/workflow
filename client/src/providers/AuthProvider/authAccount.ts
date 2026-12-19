import { LocalKey } from 'hooks/useLocalStorage';
import type { useLocalStorage } from 'hooks/useLocalStorage';

type Storage = ReturnType<typeof useLocalStorage>;

export interface AuthAccount {
    id: string | null;
    phone: string | null;
    flushed_at: number | null;
    locked_at: number | null;
    entered_at: number | null;
    active_at: number | null;
    auto_lock_mode: string | null;
    auto_lock_ttl: number | null;
}

const EMPTY_ACCOUNT: AuthAccount = {
    id: null,
    phone: null,
    flushed_at: null,
    locked_at: null,
    entered_at: null,
    active_at: null,
    auto_lock_mode: null,
    auto_lock_ttl: null,
};

const textOf = (value: unknown) => (typeof value === 'string' && value ? value : null);
const positiveOf = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

export function parseAccount(raw: string): AuthAccount {
    try {
        const value: unknown = JSON.parse(raw);
        if (!value || typeof value !== 'object') return EMPTY_ACCOUNT;
        const record = value as Record<keyof AuthAccount, unknown>;
        return {
            id: textOf(record.id),
            phone: textOf(record.phone),
            flushed_at: positiveOf(record.flushed_at),
            locked_at: positiveOf(record.locked_at),
            entered_at: positiveOf(record.entered_at),
            active_at: positiveOf(record.active_at),
            auto_lock_mode: textOf(record.auto_lock_mode),
            auto_lock_ttl: positiveOf(record.auto_lock_ttl),
        };
    } catch {
        return EMPTY_ACCOUNT;
    }
}

export const readAccount = (storage: Storage) => parseAccount(storage.get(LocalKey.auth.account, ''));

export function writeAccount(storage: Storage, changes: Partial<AuthAccount>): AuthAccount {
    const next = { ...readAccount(storage), ...changes };
    if (Object.values(next).every((value) => value === null)) storage.remove(LocalKey.auth.account);
    else storage.set(LocalKey.auth.account, JSON.stringify(next));
    return next;
}

export const isFlushed = (storage: Storage) => readAccount(storage).flushed_at !== null;
