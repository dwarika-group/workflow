import type { ModuleId } from 'routes/NavigationContext';
import type { QueueItem } from './ToastStack.types';

export interface EnqueueOptions {
    message: string;
    onCommit?: () => void | Promise<unknown>;
    onUndo?: () => void;
    restore?: () => void;
    undo?: boolean;
    undoLabel?: string;
    commitOnDismiss?: boolean;
    immediate?: boolean;
    enqueuedAt?: number;
    ignoreDeviceActivity?: boolean;
    global?: boolean;
    replaceKey?: string;
    onLeave?: () => void;
}

export type InternalItem = QueueItem & {
    onCommit: () => void | Promise<unknown>;
    commitOnDismiss?: boolean;
    onUndo?: () => void;
    restore?: () => void;
    replaceKey?: string;
    onLeave?: () => void;
    module?: ModuleId;
    fixedStart?: boolean;
    elapsedMs?: number;
};

export interface ToastContextValue {
    enqueue: (options: EnqueueOptions) => () => void;
}
