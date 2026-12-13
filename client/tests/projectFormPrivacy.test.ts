import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { STORAGE_KEY_PREFIX } from 'config/storage';
import { getRecord } from 'services/indexedDb';

it('discards a project cache that could contain form passwords', async () => {
    const owner = 'owner-with-old-project-options';
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(`${STORAGE_KEY_PREFIX}:${owner}`);
        request.onupgradeneeded = () => {
            const store = request.result.createObjectStore('DataChainlistProjects', { keyPath: 'id' });
            store.put({
                id: 'project',
                form_settings: {
                    blueprint: {
                        setting_internal_form_enabled: true,
                        setting_password_protect_form: 'old-password',
                        serial_number_limit: 100,
                    },
                },
            });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    db.close();
    expect(await getRecord(owner, 'DataChainlistProjectOptions', 'project')).toBeUndefined();
    const upgraded = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(`${STORAGE_KEY_PREFIX}:${owner}`);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    expect(upgraded.objectStoreNames.contains('DataChainlistProjects')).toBe(false);
    upgraded.close();
});
