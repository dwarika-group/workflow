export function observeDialogViewport() {
    const viewport = window.visualViewport;
    const root = document.documentElement;
    if (!viewport) return;

    let frame = 0;
    const update = () => {
        frame = 0;
        if (viewport.height <= 0) return;

        const top = Math.max(0, viewport.offsetTop);
        const bottom = Math.max(0, root.clientHeight - top - viewport.height);
        root.style.setProperty('--dialog-viewport-top', `${top}px`);
        root.style.setProperty('--dialog-viewport-height', `${viewport.height}px`);
        root.style.setProperty('--dialog-viewport-bottom', `${bottom}px`);
    };
    const scheduleUpdate = () => {
        if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    viewport.addEventListener('resize', scheduleUpdate);
    viewport.addEventListener('scroll', scheduleUpdate);
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('pageshow', scheduleUpdate);

    return () => {
        window.cancelAnimationFrame(frame);
        viewport.removeEventListener('resize', scheduleUpdate);
        viewport.removeEventListener('scroll', scheduleUpdate);
        window.removeEventListener('resize', scheduleUpdate);
        window.removeEventListener('pageshow', scheduleUpdate);
        root.style.removeProperty('--dialog-viewport-top');
        root.style.removeProperty('--dialog-viewport-height');
        root.style.removeProperty('--dialog-viewport-bottom');
    };
}
