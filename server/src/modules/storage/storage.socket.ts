import { emitToUsers } from 'core/emitter';
import logger from 'util/logger.util';
import type { ShapedSharedStorageFile, ShapedStorageFile } from './storage.types';

type StorageEvents = {
    'storage:file:create': { file: ShapedStorageFile };
    'storage:file:modify': { file: ShapedStorageFile };
    'storage:file:remove': { id: string };
    'storage:shared:create': { file: ShapedSharedStorageFile };
    'storage:shared:modify': { file: ShapedSharedStorageFile };
    'storage:shared:remove': { id: string };
};

export function emitStorageEvent<Event extends keyof StorageEvents>(
    event: Event,
    employeeIds: readonly string[],
    payload: StorageEvents[Event],
): void {
    if (!employeeIds.length) return;
    try {
        emitToUsers([...employeeIds], event, payload);
    } catch (error) {
        logger.warn(`[Storage] Could not emit ${event}: ${(error as Error).message}`);
    }
}
