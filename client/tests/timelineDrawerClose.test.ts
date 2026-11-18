import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
    mainOpen: true,
    noteOpen: true,
    closeMain: vi.fn(),
    closeNote: vi.fn(),
    toggleMain: vi.fn(),
    toggleNote: vi.fn(),
    setTab: vi.fn(),
    selectProject: vi.fn(),
}));

vi.mock('providers/MenuProvider', () => ({
    useMenuContext: () => ({ close: fake.closeMain, toggle: fake.toggleMain }),
}));
vi.mock('providers/NoteProvider', () => ({
    useNoteContext: () => ({ close: fake.closeNote, toggle: fake.toggleNote }),
}));

import { useTimelineNavigation } from 'features/chainlists/layout/Main/useTimelineNavigation';

type Input = Parameters<typeof useTimelineNavigation>[0];

const navigation = (overrides: Partial<Input> = {}) => {
    const capture = vi.fn<(actions: ReturnType<typeof useTimelineNavigation>) => void>();
    function Probe() {
        capture(
            useTimelineNavigation({
                setTab: fake.setTab,
                slotOrder: [4, 7, 2],
                slotStates: {
                    4: { selectedProject: { id: 'project-a' } },
                    7: { selectedProject: { id: 'project-b' } },
                    2: { selectedProject: null },
                },
                currentTimelineSlotIndex: 2,
                timelineHandleRefs: { current: [null, null, { selectTimeline: fake.selectProject }] },
                ...overrides,
            }),
        );
        return null;
    }
    renderToStaticMarkup(createElement(Probe));
    return capture.mock.calls[0]![0];
};

beforeEach(() => {
    vi.clearAllMocks();
    fake.mainOpen = true;
    fake.noteOpen = true;
    fake.closeMain.mockImplementation(() => {
        fake.mainOpen = false;
    });
    fake.closeNote.mockImplementation(() => {
        fake.noteOpen = false;
    });
});

const expectDrawersClosed = () => {
    expect(fake.mainOpen).toBe(false);
    expect(fake.noteOpen).toBe(false);
    expect(fake.toggleMain).not.toHaveBeenCalled();
    expect(fake.toggleNote).not.toHaveBeenCalled();
};

describe('timeline navigation closes side drawers', () => {
    it.each(['TIMELINE', 'TIMELINE_1'])('closes both drawers when selecting populated %s', (tab) => {
        navigation().handleSelectTab(tab);

        expect(fake.setTab).toHaveBeenCalledWith(tab);
        expect(fake.closeMain).toHaveBeenCalledOnce();
        expect(fake.closeNote).toHaveBeenCalledOnce();
        expectDrawersClosed();
    });

    it('keeps both drawers closed when the active populated timeline is clicked again', () => {
        const { handleSelectTab } = navigation();
        handleSelectTab('TIMELINE');
        handleSelectTab('TIMELINE');

        expect(fake.closeMain).toHaveBeenCalledTimes(2);
        expect(fake.closeNote).toHaveBeenCalledTimes(2);
        expectDrawersClosed();
    });

    it.each(['WORKSPACE', 'TIMELINE_2', 'TIMELINE_3'])(
        'leaves drawer state alone when selecting %s without a project timeline',
        (tab) => {
            navigation().handleSelectTab(tab);

            expect(fake.setTab).toHaveBeenCalledWith(tab);
            expect(fake.closeMain).not.toHaveBeenCalled();
            expect(fake.closeNote).not.toHaveBeenCalled();
            expect(fake.mainOpen).toBe(true);
            expect(fake.noteOpen).toBe(true);
        },
    );

    it('leaves an uninitialized empty/default timeline alone', () => {
        navigation({ slotOrder: [0], slotStates: {} }).handleSelectTab('TIMELINE');

        expect(fake.closeMain).not.toHaveBeenCalled();
        expect(fake.closeNote).not.toHaveBeenCalled();
    });

    it('selects the chosen project and closes both drawers after the + picker is confirmed', () => {
        const { handleSelectTimeline } = navigation();
        expect(fake.closeMain).not.toHaveBeenCalled();
        expect(fake.closeNote).not.toHaveBeenCalled();

        handleSelectTimeline('new-project');

        expect(fake.selectProject).toHaveBeenCalledWith('new-project');
        expect(fake.closeMain).toHaveBeenCalledOnce();
        expect(fake.closeNote).toHaveBeenCalledOnce();
        expectDrawersClosed();
    });

    it('ignores an empty picker result or a timeline slot that is no longer available', () => {
        navigation().handleSelectTimeline('');
        navigation({ currentTimelineSlotIndex: undefined }).handleSelectTimeline('new-project');
        navigation({ timelineHandleRefs: { current: [] } }).handleSelectTimeline('new-project');

        expect(fake.selectProject).not.toHaveBeenCalled();
        expect(fake.closeMain).not.toHaveBeenCalled();
        expect(fake.closeNote).not.toHaveBeenCalled();
    });

    it('does not close drawers when slots are merely restored or updated in the background', () => {
        navigation();
        navigation({ currentTimelineSlotIndex: 4 });

        expect(fake.closeMain).not.toHaveBeenCalled();
        expect(fake.closeNote).not.toHaveBeenCalled();
    });
});
