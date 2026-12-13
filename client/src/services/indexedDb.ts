import { STORAGE_KEY_PREFIX } from 'config/storage';
import { normalizeStoredFrequencyRecord } from 'utils/storedFrequency';

export type IndexedDbStore =
    | 'SystemQueue'
    | 'SystemSearchHistory'
    | 'DataChainlistTimeline'
    | 'SystemSearchFilter'
    | 'DataEmployees'
    | 'DataTimetableLeave'
    | 'DataTimetableClosure'
    | 'DataTimetableHoliday'
    | 'DataTimetableWeek'
    | 'DataBroadcasts'
    | 'DataChecklistUnplanned'
    | 'DataChecklistRepeating'
    | 'DataChecklistDelegated'
    | 'DataAttendanceRecords'
    | 'DataAttendanceDevices'
    | 'DataPipelineBlueprints'
    | 'DataPipelineProjectCatalog'
    | 'DataPipelineRepeating'
    | 'DataPerformanceAnalyze'
    | 'DataPerformanceLeaderboard'
    | 'DataPerformanceDisputes'
    | 'DataPerformanceDiscredits'
    | 'DataChainlistWorkspace'
    | 'DataChainlistForms'
    | 'DataChainlistBlueprints'
    | 'DataChainlistProjectOptions'
    | 'SystemFileBlobs';

const STORES: IndexedDbStore[] = [
    'SystemQueue',
    'SystemSearchHistory',
    'DataChainlistTimeline',
    'SystemSearchFilter',
    'DataEmployees',
    'DataTimetableLeave',
    'DataTimetableClosure',
    'DataTimetableHoliday',
    'DataTimetableWeek',
    'DataBroadcasts',
    'DataChecklistUnplanned',
    'DataChecklistRepeating',
    'DataChecklistDelegated',
    'DataAttendanceRecords',
    'DataAttendanceDevices',
    'DataPipelineBlueprints',
    'DataPipelineProjectCatalog',
    'DataPipelineRepeating',
    'DataPerformanceAnalyze',
    'DataPerformanceLeaderboard',
    'DataPerformanceDisputes',
    'DataPerformanceDiscredits',
    'DataChainlistWorkspace',
    'DataChainlistForms',
    'DataChainlistBlueprints',
    'DataChainlistProjectOptions',
    'SystemFileBlobs',
];

const dbCache = new Map<string, Promise<IDBDatabase>>();

function openAtVersion(employeeId: string, version?: number): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(`${STORAGE_KEY_PREFIX}:${employeeId}`, version);
        request.onupgradeneeded = () => {
            // Discard project caches that could contain passwords during the schema upgrade.
            for (const store of ['DataChainlistProjects', 'DataPipelineProjects']) {
                if (request.result.objectStoreNames.contains(store)) request.result.deleteObjectStore(store);
            }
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

function openDatabase(employeeId: string): Promise<IDBDatabase> {
    const cached = dbCache.get(employeeId);
    if (cached) return cached;

    const opened = openAtVersion(employeeId).then((db) => {
        const missingStore = STORES.some((store) => !db.objectStoreNames.contains(store));
        if (!missingStore) return db;
        const nextVersion = db.version + 1;
        db.close();
        return openAtVersion(employeeId, nextVersion);
    });
    dbCache.set(employeeId, opened);
    return opened;
}

const cacheableRecord = (store: IndexedDbStore, id: unknown): boolean =>
    typeof id !== 'string' ||
    !id.startsWith('temp_') ||
    !/^Data(?:Checklist|Chainlist|Performance|Pipeline)/.test(store);

export async function getRecord<T>(employeeId: string, store: IndexedDbStore, id: string): Promise<T | undefined> {
    if (!cacheableRecord(store, id)) return undefined;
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

const FREQUENCY_STORES = new Set<IndexedDbStore>(['DataBroadcasts', 'DataPipelineRepeating']);

export async function getAllRecords<T>(employeeId: string, store: IndexedDbStore): Promise<T[]> {
    try {
        const request = (await openDatabase(employeeId)).transaction(store, 'readonly').objectStore(store).getAll();
        return await new Promise<T[]>((resolve) => {
            request.onsuccess = () => {
                const records = ((request.result as Array<T & { id?: string }> | undefined) ?? []).filter(({ id }) =>
                    cacheableRecord(store, id),
                );
                resolve(FREQUENCY_STORES.has(store) ? records.map(normalizeStoredFrequencyRecord) : records);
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
    if (!cacheableRecord(store, record.id)) return;
    try {
        const existing = await getRecord<T>(employeeId, store, record.id);
        const now = Date.now();
        const stamped = { ...record, created_at: existing?.created_at ?? now, updated_at: now } as T;
        const tx = (await openDatabase(employeeId)).transaction(store, 'readwrite');
        tx.objectStore(store).put(stamped);
        await new Promise<void>((resolve) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch {
        return;
    }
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
        records
            .filter(({ id }) => cacheableRecord(store, id))
            .forEach((record) => {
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
        await new Promise<void>((resolve) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch {
        return;
    }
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
        await new Promise<void>((resolve) => {
            tx.oncomplete = () => resolve();
            tx.onabort = () => resolve();
        });
    } catch {
        return;
    }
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
        const confirmed = records.filter(({ id }) => cacheableRecord(store, id));
        const incoming = new Set(confirmed.map((record) => record.id));

        const existingRequest = objectStore.getAll();
        existingRequest.onsuccess = () => {
            for (const existing of existingRequest.result as T[]) {
                if (incoming.has(existing.id)) continue;
                if (cacheableRecord(store, existing.id) && !isInScope(existing)) continue;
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

        await new Promise<void>((resolve) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch {
        return;
    }
}

export async function deleteRecords(employeeId: string, store: IndexedDbStore, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    try {
        const tx = (await openDatabase(employeeId)).transaction(store, 'readwrite');
        ids.forEach((id) => tx.objectStore(store).delete(id));
        await new Promise<void>((resolve) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch {
        return;
    }
}

export async function clearStore(employeeId: string, store: IndexedDbStore): Promise<void> {
    try {
        const tx = (await openDatabase(employeeId)).transaction(store, 'readwrite');
        tx.objectStore(store).clear();
        await new Promise<void>((resolve) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch {
        return;
    }
}
