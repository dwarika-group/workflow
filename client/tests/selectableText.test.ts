import { afterEach, describe, expect, it, vi } from 'vitest';
import { SELECTABLE_TEXT_SELECTOR, selectActiveText } from 'hooks/useSelectableText';

afterEach(() => vi.unstubAllGlobals());

describe('selecting text within one task name or timeline cell', () => {
    it.each([true, false])('handles Select All only when both ends are in the same text block (%s)', (sameBlock) => {
        vi.stubGlobal('Node', { ELEMENT_NODE: 1 });
        const anchorBlock = {};
        const focusBlock = sameBlock ? anchorBlock : {};
        const anchor = { nodeType: 1, closest: vi.fn(() => anchorBlock) };
        const focus = { nodeType: 1, closest: vi.fn(() => focusBlock) };
        const selection = {
            isCollapsed: false,
            anchorNode: anchor,
            focusNode: focus,
            selectAllChildren: vi.fn(),
        };
        const document = { getSelection: () => selection } as unknown as Document;
        const preventDefault = vi.fn();
        const event = { key: 'a', metaKey: true, preventDefault } as unknown as KeyboardEvent;

        selectActiveText(event, document);

        expect(anchor.closest).toHaveBeenCalledWith(SELECTABLE_TEXT_SELECTOR);
        if (sameBlock) {
            expect(preventDefault).toHaveBeenCalledOnce();
            expect(selection.selectAllChildren).toHaveBeenCalledExactlyOnceWith(anchorBlock);
        } else {
            expect(preventDefault).not.toHaveBeenCalled();
            expect(selection.selectAllChildren).not.toHaveBeenCalled();
        }
    });
});
