import type { QueueItem } from './ToastStack.types';

export interface EnqueueOptions {
    message: string;
    onCommit?: () => void | Promise<unknown>;
    onUndo?: () => void;
    restore?: () => void;
    undo?: boolean;
    immediate?: boolean;
}

export type InternalItem = QueueItem & {
    onCommit: () => void | Promise<unknown>;
    onUndo?: () => void;
    restore?: () => void;
};

export interface ToastContextValue {
    enqueue: (options: EnqueueOptions) => () => void;
}
