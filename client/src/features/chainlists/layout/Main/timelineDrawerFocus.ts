export interface TimelineDrawer {
    isOpen: boolean;
    setAutomatically: (isOpen: boolean) => void;
    getInteractionVersion: () => number;
}

export function createTimelineDrawerFocus() {
    let previous: { open: boolean[]; versions: number[] } | null = null;

    return {
        enter(drawers: readonly [TimelineDrawer, TimelineDrawer]) {
            // Keep the original preference when switching between populated timelines.
            previous ??= {
                open: drawers.map((drawer) => drawer.isOpen),
                versions: drawers.map((drawer) => drawer.getInteractionVersion()),
            };
            drawers.forEach((drawer) => drawer.setAutomatically(false));
        },
        leave(drawers: readonly [TimelineDrawer, TimelineDrawer]) {
            const saved = previous;
            previous = null;
            if (!saved) return;
            if (drawers.some((drawer, index) => drawer.getInteractionVersion() !== saved.versions[index])) return;
            drawers.forEach((drawer, index) => drawer.setAutomatically(saved.open[index]!));
        },
        reset() {
            previous = null;
        },
    };
}
