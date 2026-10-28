export interface QueueItem {
    key: string;
    message: string;
    undo: boolean;
    enqueuedAt: number;
    showProgress?: boolean;
}

export interface ToastStackProps {
    queue: QueueItem[];
    exitingKeys: Map<string, 'dismiss' | 'undo'>;
    onStartExit: (key: string, action: 'dismiss' | 'undo') => void;
    onUndo: (key: string) => void;
    onDismiss: (key: string) => void;
}
