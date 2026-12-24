import { emitToUsers } from 'core/emitter';
import logger from 'util/logger.util';
import type { ShapedReceivedStorageFile, ShapedStorageFile } from './storage.types';

type StorageEvents = {
    'storage:owned:create': { file: ShapedStorageFile };
    'storage:owned:modify': { file: ShapedStorageFile };
    'storage:owned:remove': { id: string };
    'storage:received:create': { file: ShapedReceivedStorageFile };
    'storage:received:modify': { file: ShapedReceivedStorageFile };
    'storage:received:remove': { id: string };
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
