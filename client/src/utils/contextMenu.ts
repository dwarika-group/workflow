const EDITABLE = 'input, textarea, [contenteditable]:not([contenteditable="false"])';

export const allowsContextMenu = (target: EventTarget | null): boolean => {
    const element = target as Partial<Pick<Element, 'closest'>> | null;
    return typeof element?.closest === 'function' && element.closest(EDITABLE) !== null;
};

export function blockContextMenu(target: Pick<Window, 'addEventListener'> = window): void {
    target.addEventListener('contextmenu', (event) => {
        if (!allowsContextMenu(event.target)) event.preventDefault();
    });
}
