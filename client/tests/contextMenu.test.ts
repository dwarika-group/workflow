import { describe, expect, it, vi } from 'vitest';
import { allowsContextMenu, blockContextMenu } from 'utils/contextMenu';

const element = (editable: boolean) => ({ closest: () => (editable ? {} : null) }) as unknown as EventTarget;

const fire = (target: EventTarget | null) => {
    let listener: ((event: Event) => void) | undefined;
    blockContextMenu({ addEventListener: (_: string, handler: unknown) => (listener = handler as never) } as never);
    const preventDefault = vi.fn();
    listener?.({ target, preventDefault } as unknown as Event);
    return preventDefault;
};

describe('right click', () => {
    it('blocks the browser menu everywhere else', () => {
        expect(fire(element(false))).toHaveBeenCalledOnce();
        expect(fire(null)).toHaveBeenCalledOnce();
    });

    it('keeps the menu in text fields so pasting still works', () => {
        expect(allowsContextMenu(element(true))).toBe(true);
        expect(fire(element(true))).not.toHaveBeenCalled();
    });
});
