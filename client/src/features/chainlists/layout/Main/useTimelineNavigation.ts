import { useCallback } from 'react';
import type { RefObject } from 'react';
import { useMenuContext } from 'providers/MenuProvider';
import { useNoteContext } from 'providers/NoteProvider';
import type { TimelineSlotHandle } from 'features/chainlists/timeline/series/TimelineView.types';
import { timelinePositionFromTabId, WORKSPACE_TAB_ID } from './ChainlistsLayout.model';

interface TimelineNavigationInput {
    setTab: (tab: string) => void;
    slotOrder: number[];
    slotStates: Record<number, { selectedProject: { id: string } | null }>;
    currentTimelineSlotIndex: number | undefined;
    timelineHandleRefs: RefObject<(Pick<TimelineSlotHandle, 'selectTimeline'> | null)[]>;
}

export function useTimelineNavigation({
    setTab,
    slotOrder,
    slotStates,
    currentTimelineSlotIndex,
    timelineHandleRefs,
}: TimelineNavigationInput) {
    const { close: closeMain } = useMenuContext();
    const { close: closeNote } = useNoteContext();

    const closeDrawersForProject = useCallback(
        (projectId: string | null | undefined) => {
            if (!projectId) return;
            closeMain();
            closeNote();
        },
        [closeMain, closeNote],
    );

    const handleSelectTab = useCallback(
        (next: string) => {
            if (next !== WORKSPACE_TAB_ID) {
                const slotIndex = slotOrder[timelinePositionFromTabId(next)];
                closeDrawersForProject(slotIndex === undefined ? null : slotStates[slotIndex]?.selectedProject?.id);
            }
            setTab(next);
        },
        [setTab, slotOrder, slotStates, closeDrawersForProject],
    );

    const handleSelectTimeline = useCallback(
        (projectId: string) => {
            if (!projectId || currentTimelineSlotIndex === undefined) return;
            const timeline = timelineHandleRefs.current[currentTimelineSlotIndex];
            if (!timeline) return;
            timeline.selectTimeline(projectId);
            closeDrawersForProject(projectId);
        },
        [currentTimelineSlotIndex, timelineHandleRefs, closeDrawersForProject],
    );

    return { handleSelectTab, handleSelectTimeline };
}
