import { stableStringify } from 'utils/stableStringify';

export const MAX_DIALOG_ROWS = 100;

export const CHANGED_ELSEWHERE_MESSAGE = 'Changes were made from another device.';

export const ensureBlankRowOnActiveTab = <T>(rows: T[], isActiveTab: boolean, createRow: () => T): T[] =>
    isActiveTab && rows.length === 0 ? [createRow()] : rows;

export type SourceChange<S> = { kind: 'none' } | { kind: 'refresh'; previous: S } | { kind: 'conflict'; previous: S };

export interface SourceTracker<S> {
    observe: (source: S, isOpen: boolean, isDirty: () => boolean) => SourceChange<S>;
    reset: (source: S) => void;
}

const NO_CHANGE: SourceChange<never> = { kind: 'none' };

export function createSourceTracker<S>(initial: S): SourceTracker<S> {
    let seen = initial;
    let seenKey = stableStringify(initial);

    return {
        reset(source) {
            seen = source;
            seenKey = stableStringify(source);
        },
        observe(source, isOpen, isDirty) {
            const key = stableStringify(source);
            if (key === seenKey) return NO_CHANGE;
            const previous = seen;
            seen = source;
            seenKey = key;
            if (!isOpen) return NO_CHANGE;
            return isDirty() ? { kind: 'conflict', previous } : { kind: 'refresh', previous };
        },
    };
}
