import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { useMenuContext } from 'providers/MenuProvider';
import { useNoteContext } from 'providers/NoteProvider';
import type { TimelineSlotHandle } from 'features/chainlists/timeline/series/TimelineView.types';
import { timelinePositionFromTabId, WORKSPACE_TAB_ID } from './ChainlistsLayout.model';
import { createTimelineDrawerFocus } from './timelineDrawerFocus';
import { queueSignal } from 'services/apiClient';

interface TimelineNavigationInput {
    setTab: (tab: string) => void;
    slotOrder: number[];
    slotStates: Record<number, { selectedProject: { id: string } | null }>;
    currentTimelineSlotIndex: number | undefined;
    timelineHandleRefs: RefObject<(Pick<TimelineSlotHandle, 'selectTimeline'> | null)[]>;
    activeTimelineKey: string | null;
    navigationEntry?: object;
    scopeKey: string;
}

export function useTimelineNavigation({
    setTab,
    slotOrder,
    slotStates,
    currentTimelineSlotIndex,
    timelineHandleRefs,
    activeTimelineKey,
    navigationEntry,
    scopeKey,
}: TimelineNavigationInput) {
    const main = useMenuContext();
    const note = useNoteContext();
    const drawers = useRef([main, note] as const);
    const previousScope = useRef(scopeKey);
    const [focus] = useState(createTimelineDrawerFocus);

    useEffect(() => {
        drawers.current = [main, note];
    }, [main, note]);

    useEffect(() => {
        if (previousScope.current !== scopeKey) {
            focus.reset();
            previousScope.current = scopeKey;
        }
        if (activeTimelineKey) focus.enter(drawers.current);
        else focus.leave(drawers.current);
    }, [activeTimelineKey, navigationEntry, scopeKey, focus]);

    useEffect(() => {
        const unsubscribe = queueSignal.onSessionWipe(() => focus.reset());
        return () => {
            unsubscribe();
            // Do not restore a previous user's or screen's state after unmount.
            focus.reset();
        };
    }, [focus]);

    const handleSelectTab = useCallback(
        (next: string) => {
            if (next !== WORKSPACE_TAB_ID) {
                const slotIndex = slotOrder[timelinePositionFromTabId(next)];
                if (slotIndex !== undefined && slotStates[slotIndex]?.selectedProject) focus.enter(drawers.current);
                else focus.leave(drawers.current);
            } else {
                focus.leave(drawers.current);
            }
            setTab(next);
        },
        [setTab, slotOrder, slotStates, focus],
    );

    const handleSelectTimeline = useCallback(
        (projectId: string) => {
            if (!projectId || currentTimelineSlotIndex === undefined) return;
            const timeline = timelineHandleRefs.current[currentTimelineSlotIndex];
            if (!timeline) return;
            timeline.selectTimeline(projectId);
            focus.enter(drawers.current);
        },
        [currentTimelineSlotIndex, timelineHandleRefs, focus],
    );

    return { handleSelectTab, handleSelectTimeline };
}
