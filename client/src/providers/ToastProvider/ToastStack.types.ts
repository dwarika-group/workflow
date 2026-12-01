export interface QueueItem {
    key: string;
    message: string;
    undo: boolean;
    undoLabel?: string;
    enqueuedAt: number;
    showProgress?: boolean;
}

export interface ToastStackProps {
    queue: QueueItem[];
    exitingKeys: Map<string, 'dismiss' | 'undo'>;
    onStartExit: (key: string, action: 'dismiss' | 'undo') => void;
}
