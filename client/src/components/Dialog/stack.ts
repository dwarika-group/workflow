import { useEffect, useState } from 'react';
import type { Theme } from '@mui/material/styles';
import { DESKTOP_BREAKPOINT } from 'hooks/useResponsive';

export const DialogPriority = {
    RESTRICT: 0,
    SIGNIN: 1,
    DEFAULT: 2,
} as const;

interface StackEntry {
    priority: number;
    hide: () => void;
    show: () => void;
}

const stack: StackEntry[] = [];

function currentVisible(): StackEntry | null {
    let best: StackEntry | null = null;
    for (const entry of stack) {
        if (!best || entry.priority <= best.priority) best = entry;
    }
    return best;
}

function recompute(): void {
    const visible = currentVisible();
    for (const entry of stack) {
        if (entry === visible) entry.show();
        else entry.hide();
    }
}

function pushEntry(entry: StackEntry): void {
    stack.push(entry);
    recompute();
}

function popEntry(entry: StackEntry): void {
    const index = stack.indexOf(entry);
    if (index === -1) return;
    stack.splice(index, 1);
    recompute();
}

export function useDialogStackVisibility(isOpen: boolean, priority: number = DialogPriority.DEFAULT): boolean {
    const [suppressed, setSuppressed] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        const entry: StackEntry = {
            priority,
            hide: () => setSuppressed(true),
            show: () => setSuppressed(false),
        };
        pushEntry(entry);
        return () => popEntry(entry);
    }, [isOpen, priority]);

    return suppressed;
}

export const hiddenDialogSx = { visibility: 'hidden' as const, pointerEvents: 'none' as const };

export const dialogZIndexSx = {
    zIndex: (theme: Theme) => ({ xs: theme.zIndex.snackbar + 1, [DESKTOP_BREAKPOINT]: theme.zIndex.modal }),
};
