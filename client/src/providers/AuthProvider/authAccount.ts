import { LocalKey, STORAGE_KEY_PREFIX } from 'hooks/useLocalStorage';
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

const SESSION_FIELDS = ['id', 'phone', 'flushed_at'] as const;
const OWNED_PIN_FIELDS = ['locked_at', 'entered_at', 'active_at'] as const;
const PIN_FIELDS = [...OWNED_PIN_FIELDS, 'auto_lock_mode', 'auto_lock_ttl'] as const;

type SessionRecord = Pick<AuthAccount, (typeof SESSION_FIELDS)[number]>;
type PinRecord = Pick<AuthAccount, (typeof PIN_FIELDS)[number]> & { owner: string | null };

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

function readSession(storage: Storage): SessionRecord {
    const { id, phone, flushed_at } = parseAccount(storage.get(LocalKey.auth.account, ''));
    return { id, phone, flushed_at };
}

function readPin(storage: Storage): PinRecord {
    const raw = storage.get(LocalKey.auth.pin, '');
    const { locked_at, entered_at, active_at, auto_lock_mode, auto_lock_ttl } = parseAccount(raw);
    let owner: string | null = null;
    try {
        owner = textOf((JSON.parse(raw) as { owner?: unknown } | null)?.owner);
    } catch {
        owner = null;
    }
    return { owner, locked_at, entered_at, active_at, auto_lock_mode, auto_lock_ttl };
}

export function readAccount(storage: Storage): AuthAccount {
    const session = readSession(storage);
    const pin = readPin(storage);
    const owned = pin.owner !== null && pin.owner === session.id;
    return {
        ...session,
        locked_at: owned ? pin.locked_at : null,
        entered_at: owned ? pin.entered_at : null,
        active_at: owned ? pin.active_at : null,
        auto_lock_mode: pin.auto_lock_mode,
        auto_lock_ttl: pin.auto_lock_ttl,
    };
}

const touches = (changes: Partial<AuthAccount>, fields: readonly (keyof AuthAccount)[]) =>
    fields.some((field) => field in changes);

function store(storage: Storage, key: LocalKey, record: Record<string, unknown>) {
    if (Object.values(record).every((value) => value === null)) storage.remove(key);
    else storage.set(key, JSON.stringify(record));
}

export function writeAccount(storage: Storage, changes: Partial<AuthAccount>): AuthAccount {
    const previous = readAccount(storage);
    const switched = 'id' in changes && changes.id !== previous.id;
    const next = {
        ...previous,
        ...(switched ? { locked_at: null, entered_at: null, active_at: null } : {}),
        ...changes,
    };
    if (touches(changes, SESSION_FIELDS)) {
        store(storage, LocalKey.auth.account, { id: next.id, phone: next.phone, flushed_at: next.flushed_at });
    }
    if (touches(changes, PIN_FIELDS) || switched) {
        const owned = OWNED_PIN_FIELDS.some((field) => next[field] !== null);
        store(storage, LocalKey.auth.pin, {
            owner: owned ? next.id : null,
            locked_at: next.locked_at,
            entered_at: next.entered_at,
            active_at: next.active_at,
            auto_lock_mode: next.auto_lock_mode,
            auto_lock_ttl: next.auto_lock_ttl,
        });
    }
    return next;
}

export const isFlushed = (storage: Storage) => readSession(storage).flushed_at !== null;

export const SESSION_STORAGE_KEY = `${STORAGE_KEY_PREFIX}:${LocalKey.auth.account}`;
export const PIN_STORAGE_KEY = `${STORAGE_KEY_PREFIX}:${LocalKey.auth.pin}`;

export const isAccountStorageKey = (key: string | null) =>
    key === null || key === SESSION_STORAGE_KEY || key === PIN_STORAGE_KEY;
