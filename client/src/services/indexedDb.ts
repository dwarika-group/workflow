import { STORAGE_KEY_PREFIX } from 'config/storage';

export type IndexedDbStore =
    | 'SystemQueue'
    | 'SystemSearchHistory'
    | 'SystemSearchFilter'
    | 'SystemFileBlobs'
    | 'SystemTimelineTabs'
    | 'SystemWorkspaceExpansion'
    | 'SystemBlueprintExpansion'
    | 'ListAttendanceDevices'
    | 'ListAttendanceScreensavers'
    | 'DataPerformanceAnalyze'
    | 'ListChecklistUnplanned'
    | 'ListChecklistRepeating'
    | 'ListChecklistDelegated'
    | 'ListChecklistBlueprints'
    | 'ListChainlistTimeline'
    | 'ListChainlistWorkspace'
    | 'ListChainlistForms'
    | 'ListChainlistBlueprints'
    | 'ListChainlistProjects'
    | 'ListPipelineBlueprints'
    | 'ListPipelineProjects'
    | 'ListPipelineRepeating'
    | 'ListPerformanceLeaderboard'
    | 'ListPerformanceDisputes'
    | 'ListPerformanceDiscredits'
    | 'ListEmployees'
    | 'ListBroadcasts'
    | 'ListTimetableWeeks'
    | 'ListTimetableHolidays'
    | 'ListTimetableClosures'
    | 'ListTimetableLeaves'
    | 'ListStorageOwned'
    | 'ListStorageReceived'
    | 'ListAttendanceRecords';

const STORES: IndexedDbStore[] = [
    'SystemQueue',
    'SystemSearchHistory',
    'SystemSearchFilter',
    'SystemFileBlobs',
    'SystemTimelineTabs',
    'SystemWorkspaceExpansion',
    'SystemBlueprintExpansion',
    'ListAttendanceDevices',
    'ListAttendanceScreensavers',
    'DataPerformanceAnalyze',
    'ListChecklistUnplanned',
    'ListChecklistRepeating',
    'ListChecklistDelegated',
    'ListChecklistBlueprints',
    'ListChainlistTimeline',
    'ListChainlistWorkspace',
    'ListChainlistForms',
    'ListChainlistBlueprints',
    'ListChainlistProjects',
    'ListPipelineBlueprints',
    'ListPipelineProjects',
    'ListPipelineRepeating',
    'ListPerformanceLeaderboard',
    'ListPerformanceDisputes',
    'ListPerformanceDiscredits',
    'ListEmployees',
    'ListBroadcasts',
    'ListTimetableWeeks',
    'ListTimetableHolidays',
    'ListTimetableClosures',
    'ListTimetableLeaves',
    'ListStorageOwned',
    'ListStorageReceived',
    'ListAttendanceRecords',
];

const dbCache = new Map<string, Promise<IDBDatabase>>();

const LIST_STORES = STORES.filter((store) => store.startsWith('List'));

const storeListeners = new Map<string, Set<() => void>>();
const listenerKey = (employeeId: string, store: IndexedDbStore) => `${employeeId}\u0000${store}`;

export function subscribeStore(employeeId: string, store: IndexedDbStore, listener: () => void): () => void {
    crossTabChannel();
    const key = listenerKey(employeeId, store);
    const listeners = storeListeners.get(key) ?? new Set();
    listeners.add(listener);
    storeListeners.set(key, listeners);
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) storeListeners.delete(key);
    };
}

const notifyLocalListeners = (employeeId: string, store: IndexedDbStore) => {
    storeListeners.get(listenerKey(employeeId, store))?.forEach((listener) => listener());
};

let storeChannel: BroadcastChannel | null | undefined;
const crossTabChannel = () => {
    if (storeChannel !== undefined) return storeChannel;
    storeChannel =
        typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(`${STORAGE_KEY_PREFIX}:stores`);
    if (storeChannel) {
        storeChannel.onmessage = ({ data }: MessageEvent<{ employeeId: string; store: IndexedDbStore }>) => {
            if (data?.employeeId && data.store) notifyLocalListeners(data.employeeId, data.store);
        };
        (storeChannel as BroadcastChannel & { unref?: () => void }).unref?.();
    }
    return storeChannel;
};

const notifyStore = (employeeId: string, store: IndexedDbStore) => {
    notifyLocalListeners(employeeId, store);
    crossTabChannel()?.postMessage({ employeeId, store });
};

const isTempRecordId = (id: string) => id.startsWith('temp_');
const ownTempRecords = new Set<string>();
const ownTempKey = (employeeId: string, store: IndexedDbStore, id: string) =>
    `${listenerKey(employeeId, store)}\u0000${id}`;
const isForeignTemp = (employeeId: string, store: IndexedDbStore, id: string) =>
    isTempRecordId(id) && !ownTempRecords.has(ownTempKey(employeeId, store, id));

export function applyListUpdate<T extends { id: string }>(
    current: T[],
    update: (records: T[]) => T[],
    isForeign: (id: string) => boolean,
): { next: T[]; removedIds: string[]; changed: T[] } {
    const foreignIds = new Set(current.flatMap(({ id }) => (isForeign(id) ? [id] : [])));
    const visible = current.filter(({ id }) => !foreignIds.has(id));
    const updated = update(visible);
    const latest = new Map<string, T>();
    updated.forEach((record) => {
        if (foreignIds.has(record.id)) return;
        latest.delete(record.id);
        latest.set(record.id, record);
    });
    const next = [...latest.values()];
    const unchanged = new Set(visible);
    return {
        next,
        removedIds: visible.filter(({ id }) => !latest.has(id)).map(({ id }) => id),
        changed: next.filter((record) => !unchanged.has(record)),
    };
}

export interface PendingChanges {
    employeeId: string | null | undefined;
    store: IndexedDbStore;
    ids: string[];
}

interface PendingHold {
    employeeId: string;
    store: IndexedDbStore;
    records: Map<string, { id: string } | null>;
}

let pendingHolds: PendingHold[] = [];
let ownWriteDepth = 0;

export function asOwnWrites(write: () => void): void {
    ownWriteDepth += 1;
    try {
        write();
    } finally {
        ownWriteDepth -= 1;
    }
}

const rebasePendingChanges = (
    employeeId: string,
    store: IndexedDbStore,
    changed: { id: string }[],
    removedIds: string[],
) => {
    pendingHolds.forEach((hold) => {
        if (hold.employeeId !== employeeId || hold.store !== store) return;
        changed.forEach((record) => {
            if (hold.records.has(record.id)) hold.records.set(record.id, record);
        });
        removedIds.forEach((id) => {
            if (hold.records.has(id)) hold.records.set(id, null);
        });
    });
};

const pendingOverlay = (employeeId: string, store: IndexedDbStore) => {
    const overlay = new Map<string, { id: string } | null>();
    pendingHolds.forEach((hold) => {
        if (hold.employeeId === employeeId && hold.store === store)
            hold.records.forEach((record, id) => overlay.set(id, record));
    });
    return overlay;
};

export function withPendingChanges<T extends { id: string }>(
    records: T[],
    overlay: ReadonlyMap<string, { id: string } | null>,
): T[] {
    if (overlay.size === 0) return records;
    const seen = new Set<string>();
    const next = records.flatMap((record) => {
        if (!overlay.has(record.id)) return [record];
        seen.add(record.id);
        const pending = overlay.get(record.id) as T | null;
        return pending ? [pending] : [];
    });
    overlay.forEach((pending, id) => {
        if (pending && !seen.has(id)) next.push(pending as T);
    });
    return next;
}

const transactionDone = (tx: IDBTransaction) =>
    new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
    });

const purgeTempRecords = (db: IDBDatabase) => {
    const tx = db.transaction(LIST_STORES, 'readwrite');
    LIST_STORES.forEach((store) => {
        const request = tx.objectStore(store).openCursor(IDBKeyRange.bound('temp_', 'temp_\uffff'));
        request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) return;
            cursor.delete();
            cursor.continue();
        };
    });
    return transactionDone(tx).then(() => db);
};

const isKnownStore = (store: string): boolean => (STORES as readonly string[]).includes(store);

function openAtVersion(employeeId: string, version?: number): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(`${STORAGE_KEY_PREFIX}:${employeeId}`, version);
        request.onupgradeneeded = () => {
            Array.from(request.result.objectStoreNames)
                .filter((store) => !isKnownStore(store))
                .forEach((store) => request.result.deleteObjectStore(store));
            STORES.forEach((store) => {
                if (!request.result.objectStoreNames.contains(store)) {
                    request.result.createObjectStore(store, { keyPath: 'id' });
                }
            });
        };
        request.onsuccess = () => {
            const db = request.result;
            db.onversionchange = () => {
                db.close();
                dbCache.delete(employeeId);
            };
            resolve(db);
        };
        request.onerror = () => reject(request.error);
    });
}

export function holdPendingChanges({ employeeId, store, ids }: PendingChanges): () => void {
    if (!employeeId || ids.length === 0) return () => {};
    const hold: PendingHold = { employeeId, store, records: new Map() };
    pendingHolds = [...pendingHolds, hold];
    let released = false;
    void (async () => {
        try {
            const objectStore = (await openDatabase(employeeId)).transaction(store, 'readonly').objectStore(store);
            ids.forEach((id) => {
                const request = objectStore.get(id);
                request.onsuccess = () => {
                    if (!released) hold.records.set(id, (request.result as { id: string } | undefined) ?? null);
                };
            });
            await transactionDone(objectStore.transaction);
            if (!released) notifyLocalListeners(employeeId, store);
        } catch {
            return;
        }
    })();
    return () => {
        if (released) return;
        released = true;
        pendingHolds = pendingHolds.filter((entry) => entry !== hold);
        notifyLocalListeners(employeeId, store);
    };
}

export function applyPendingChanges<T extends { id: string }, R extends { id: string } = T>(
    employeeId: string | null | undefined,
    store: IndexedDbStore,
    items: T[],
    toItem: (record: R, item: T) => T = (record, item) => ({ ...item, ...record }),
): T[] {
    if (!employeeId) return items;
    const overlay = pendingOverlay(employeeId, store);
    if (overlay.size === 0) return items;
    const next = items.flatMap((item) => {
        if (!overlay.has(item.id)) return [item];
        const record = overlay.get(item.id) as R | null;
        return record ? [toItem(record, item)] : [];
    });
    return next.length === items.length && next.every((item, index) => item === items[index]) ? items : next;
}

export function releaseAllPendingChanges(): void {
    const released = pendingHolds;
    pendingHolds = [];
    released.forEach(({ employeeId, store }) => notifyLocalListeners(employeeId, store));
}

function openDatabase(employeeId: string): Promise<IDBDatabase> {
    const cached = dbCache.get(employeeId);
    if (cached) return cached;

    const opened = openAtVersion(employeeId)
        .then((db) => {
            const missingStore = STORES.some((store) => !db.objectStoreNames.contains(store));
            const staleStore = Array.from(db.objectStoreNames).some((store) => !isKnownStore(store));
            if (!missingStore && !staleStore) return db;
            const nextVersion = db.version + 1;
            db.close();
            return openAtVersion(employeeId, nextVersion);
        })
        .then(purgeTempRecords);
    dbCache.set(employeeId, opened);
    return opened;
}

export async function getRecord<T>(employeeId: string, store: IndexedDbStore, id: string): Promise<T | undefined> {
    try {
        const request = (await openDatabase(employeeId)).transaction(store, 'readonly').objectStore(store).get(id);
        return await new Promise<T | undefined>((resolve) => {
            request.onsuccess = () => resolve(request.result as T | undefined);
            request.onerror = () => resolve(undefined);
        });
    } catch {
        return undefined;
    }
}

export async function getAllRecords<T>(employeeId: string, store: IndexedDbStore): Promise<T[]> {
    try {
        const request = (await openDatabase(employeeId)).transaction(store, 'readonly').objectStore(store).getAll();
        return await new Promise<T[]>((resolve) => {
            request.onsuccess = () => {
                resolve((request.result as T[] | undefined) ?? []);
            };
            request.onerror = () => resolve([]);
        });
    } catch {
        return [];
    }
}

export async function putRecord<T extends { id: string; created_at: number; updated_at: number }>(
    employeeId: string,
    store: IndexedDbStore,
    record: Omit<T, 'created_at' | 'updated_at'>,
): Promise<void> {
    try {
        const existing = await getRecord<T>(employeeId, store, record.id);
        const now = Date.now();
        const stamped = { ...record, created_at: existing?.created_at ?? now, updated_at: now } as T;
        const tx = (await openDatabase(employeeId)).transaction(store, 'readwrite');
        tx.objectStore(store).put(stamped);
        await transactionDone(tx);
    } catch {
        return;
    }
    notifyStore(employeeId, store);
}

// Replace older pending saves atomically, including writes from a second tab.
export async function replaceQueuedOperation(
    employeeId: string,
    operation: { id: string; endpoint: string; fail_count: number; body?: unknown },
): Promise<void> {
    const db = await openDatabase(employeeId);
    const tx = db.transaction('SystemQueue', 'readwrite');
    const store = tx.objectStore('SystemQueue');
    const existing = store.getAll();
    existing.onsuccess = () => {
        for (const entry of existing.result) {
            if (entry.endpoint === operation.endpoint) store.delete(entry.id);
        }
        const now = Date.now();
        store.put({ ...operation, created_at: now, updated_at: now });
    };
    await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error('Could not queue the change.'));
    });
}

// An old request finishing after replacement must never put its stale payload back in the queue.
export async function updateQueuedFailure(employeeId: string, id: string, failCount: number): Promise<void> {
    const db = await openDatabase(employeeId);
    const tx = db.transaction('SystemQueue', 'readwrite');
    const store = tx.objectStore('SystemQueue');
    const request = store.get(id);
    request.onsuccess = () => {
        if (request.result) store.put({ ...request.result, fail_count: failCount, updated_at: Date.now() });
    };
    await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error('Could not update the queued change.'));
    });
}

export async function mergeRecords<T extends { id: string; created_at: number; updated_at: number }>(
    employeeId: string,
    store: IndexedDbStore,
    records: Array<Partial<T> & { id: string }>,
    insertOnly = false,
): Promise<void> {
    if (records.length === 0) return;
    try {
        const db = await openDatabase(employeeId);
        const tx = db.transaction(store, 'readwrite');
        const objectStore = tx.objectStore(store);
        const now = Date.now();
        records.forEach((record) => {
            const getRequest = objectStore.get(record.id);
            getRequest.onsuccess = () => {
                const existing = getRequest.result as T | undefined;
                if (existing && insertOnly) return;
                const merged = {
                    ...existing,
                    ...record,
                    created_at: existing?.created_at ?? now,
                    updated_at: now,
                } as T;
                objectStore.put(merged);
            };
        });
        await transactionDone(tx);
    } catch {
        return;
    }
    notifyStore(employeeId, store);
}

export async function patchMatchingRecords<T extends { updated_at: number }>(
    employeeId: string,
    store: IndexedDbStore,
    matches: (record: T) => boolean,
    changes: Partial<T>,
): Promise<void> {
    try {
        const tx = (await openDatabase(employeeId)).transaction(store, 'readwrite');
        const objectStore = tx.objectStore(store);
        const request = objectStore.openCursor();
        const now = Date.now();
        request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) return;
            const record = cursor.value as T;
            if (matches(record)) cursor.update({ ...record, ...changes, updated_at: now });
            cursor.continue();
        };
        await transactionDone(tx);
    } catch {
        return;
    }
    notifyStore(employeeId, store);
}

export async function reconcileRecords<T extends { id: string; created_at: number; updated_at: number }>(
    employeeId: string,
    store: IndexedDbStore,
    records: Array<Partial<T> & { id: string }>,
    isInScope: (existing: T) => boolean = () => true,
): Promise<void> {
    try {
        const db = await openDatabase(employeeId);
        const tx = db.transaction(store, 'readwrite');
        const objectStore = tx.objectStore(store);
        const now = Date.now();
        const confirmed = records;
        const incoming = new Set(confirmed.map((record) => record.id));

        const existingRequest = objectStore.getAll();
        existingRequest.onsuccess = () => {
            for (const existing of existingRequest.result as T[]) {
                if (incoming.has(existing.id)) continue;
                if (!isInScope(existing)) continue;
                objectStore.delete(existing.id);
            }
            confirmed.forEach((record) => {
                const getRequest = objectStore.get(record.id);
                getRequest.onsuccess = () => {
                    const existing = getRequest.result as T | undefined;
                    objectStore.put({
                        ...existing,
                        ...record,
                        created_at: existing?.created_at ?? now,
                        updated_at: now,
                    } as T);
                };
            });
        };

        await transactionDone(tx);
    } catch {
        return;
    }
    notifyStore(employeeId, store);
}

export async function deleteRecords(employeeId: string, store: IndexedDbStore, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    try {
        const tx = (await openDatabase(employeeId)).transaction(store, 'readwrite');
        ids.forEach((id) => tx.objectStore(store).delete(id));
        await transactionDone(tx);
    } catch {
        return;
    }
    notifyStore(employeeId, store);
}

export async function clearStore(employeeId: string, store: IndexedDbStore): Promise<void> {
    try {
        const tx = (await openDatabase(employeeId)).transaction(store, 'readwrite');
        tx.objectStore(store).clear();
        await transactionDone(tx);
    } catch {
        return;
    }
    notifyStore(employeeId, store);
}

export const readStoredList = async <T extends { id: string }>(employeeId: string, store: IndexedDbStore) =>
    withPendingChanges(
        (await getAllRecords<T>(employeeId, store)).filter(({ id }) => !isForeignTemp(employeeId, store, id)),
        pendingOverlay(employeeId, store),
    );

export async function updateStoredList<T extends { id: string }>(
    employeeId: string,
    store: IndexedDbStore,
    update: (records: T[]) => T[],
): Promise<void> {
    const own = ownWriteDepth > 0;
    try {
        const tx = (await openDatabase(employeeId)).transaction(store, 'readwrite');
        const objectStore = tx.objectStore(store);
        const request = objectStore.getAll();
        request.onsuccess = () => {
            const current = (request.result as T[] | undefined) ?? [];
            const overlay = own ? new Map() : pendingOverlay(employeeId, store);
            const { removedIds, changed } = applyListUpdate(
                current,
                (records) => withPendingChanges(update(records), overlay),
                (id) => isForeignTemp(employeeId, store, id),
            );
            if (own) rebasePendingChanges(employeeId, store, changed, removedIds);
            removedIds.forEach((id) => {
                objectStore.delete(id);
                ownTempRecords.delete(ownTempKey(employeeId, store, id));
            });
            changed.forEach((record) => {
                if (isTempRecordId(record.id)) ownTempRecords.add(ownTempKey(employeeId, store, record.id));
                objectStore.put(record);
            });
        };
        await transactionDone(tx);
    } catch {
        return;
    }
    notifyStore(employeeId, store);
}
