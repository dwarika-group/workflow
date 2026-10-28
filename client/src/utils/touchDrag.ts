const HOLD_MS = 350;
const MOVE_TOLERANCE_PX = 10;
const DRAGOVER_INTERVAL_MS = 50;
const EDGE_PX = 56;
const MAX_SCROLL_STEP_PX = 16;

interface TouchDragSession {
    touchId: number;
    source: HTMLElement;
    startX: number;
    startY: number;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout> | null;
    frame: number | null;
    active: boolean;
    finished: boolean;
    target: Element | null;
    accepted: boolean;
    lastOverAt: number;
    image: HTMLElement | null;
    imageSource: Element | null;
    imageOffset: { x: number; y: number } | null;
    dataTransfer: object;
    stopFollowingTouchTarget: () => void;
}

let session: TouchDragSession | null = null;

const createDataTransfer = (owner: () => TouchDragSession | null) => {
    const data = new Map<string, string>();
    return {
        dropEffect: 'move',
        effectAllowed: 'all',
        files: [],
        items: [],
        get types() {
            return [...data.keys()];
        },
        setData: (format: string, value: string) => void data.set(format, value),
        getData: (format: string) => data.get(format) ?? '',
        clearData: (format?: string) => (format ? void data.delete(format) : data.clear()),
        setDragImage: (element: Element, x: number, y: number) => {
            const current = owner();
            if (!current) return;
            current.imageSource = element;
            current.imageOffset = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
        },
    };
};

const fire = (s: TouchDragSession, type: string, target: Element, relatedTarget: Element | null = null): boolean => {
    const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: s.x,
        clientY: s.y,
        relatedTarget,
    });
    Object.defineProperty(event, 'dataTransfer', { value: s.dataTransfer });
    return target.dispatchEvent(event);
};

const findTouch = (touches: TouchList, id: number): Touch | undefined =>
    Array.from(touches).find((touch) => touch.identifier === id);

const scrollContainerOf = (element: Element | null): Element => {
    for (let node = element; node && node !== document.body; node = node.parentElement) {
        const { overflowY } = getComputedStyle(node);
        if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node;
    }
    return document.scrollingElement ?? document.documentElement;
};

const scrollStep = (distance: number): number =>
    distance >= EDGE_PX ? 0 : Math.ceil(MAX_SCROLL_STEP_PX * (1 - Math.max(distance, 0) / EDGE_PX));

const autoScroll = (s: TouchDragSession) => {
    const container = scrollContainerOf(s.target ?? s.source);
    const isPage = container === document.scrollingElement || container === document.documentElement;
    const { top, bottom } = isPage ? { top: 0, bottom: window.innerHeight } : container.getBoundingClientRect();
    const up = scrollStep(s.y - top);
    const down = scrollStep(bottom - s.y);
    if (up > 0) container.scrollTop -= up;
    else if (down > 0) container.scrollTop += down;
};

const moveImage = (s: TouchDragSession) => {
    if (!s.image || !s.imageOffset) return;
    s.image.style.transform = `translate(${s.x - s.imageOffset.x}px, ${s.y - s.imageOffset.y}px)`;
};

const showImage = (s: TouchDragSession) => {
    const from = (s.imageSource ?? s.source) as HTMLElement;
    const rect = from.getBoundingClientRect();
    const image = from.cloneNode(true) as HTMLElement;
    image.removeAttribute('id');
    image.setAttribute('aria-hidden', 'true');
    Object.assign(image.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        margin: '0',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        opacity: '0.7',
        zIndex: '9999',
    });
    s.imageOffset ??= { x: s.startX - rect.left, y: s.startY - rect.top };
    s.image = image;
    document.body.appendChild(image);
    moveImage(s);
};

const updateTarget = (s: TouchDragSession) => {
    moveImage(s);
    const hit = document.elementFromPoint(s.x, s.y);
    if (hit !== s.target) {
        if (hit) fire(s, 'dragenter', hit, s.target);
        if (s.target) fire(s, 'dragleave', s.target, hit);
        s.target = hit;
    }
    s.accepted = s.target ? !fire(s, 'dragover', s.target) : false;
    s.lastOverAt = performance.now();
};

const reset = () => {
    if (!session) return;
    session.stopFollowingTouchTarget();
    if (session.timer) clearTimeout(session.timer);
    if (session.frame !== null) cancelAnimationFrame(session.frame);
    session.image?.remove();
    session = null;
};

const finish = (s: TouchDragSession, dropped: boolean) => {
    if (s.finished) return;
    s.finished = true;
    if (s.frame !== null) cancelAnimationFrame(s.frame);
    s.frame = null;
    if (dropped) {
        updateTarget(s);
        if (s.accepted && s.target) fire(s, 'drop', s.target);
    }
    fire(s, 'dragend', s.source.isConnected ? s.source : document.documentElement);
    s.image?.remove();
    s.image = null;
};

const tick = () => {
    const s = session;
    if (!s?.active || s.finished) return;
    autoScroll(s);
    if (performance.now() - s.lastOverAt >= DRAGOVER_INTERVAL_MS) updateTarget(s);
    s.frame = requestAnimationFrame(tick);
};

const activate = () => {
    const s = session;
    if (!s) return;
    s.timer = null;
    if (!s.source.isConnected) return reset();
    s.active = true;
    if (!fire(s, 'dragstart', s.source)) return reset();
    showImage(s);
    s.frame = requestAnimationFrame(tick);
};

const onTouchStart = (event: TouchEvent) => {
    if (session) {
        const fingerStillDown = !!findTouch(event.touches, session.touchId);
        reset();
        if (fingerStillDown) return;
    }
    if (event.touches.length !== 1) return;
    const touch = event.changedTouches[0];
    const source = touch && (event.target as Element | null)?.closest?.('[draggable="true"]');
    if (!touch || !(source instanceof HTMLElement)) return;
    session = {
        touchId: touch.identifier,
        source,
        startX: touch.clientX,
        startY: touch.clientY,
        x: touch.clientX,
        y: touch.clientY,
        timer: setTimeout(activate, HOLD_MS),
        frame: null,
        active: false,
        finished: false,
        target: null,
        accepted: false,
        lastOverAt: 0,
        image: null,
        imageSource: null,
        imageOffset: null,
        dataTransfer: createDataTransfer(() => session),
        stopFollowingTouchTarget: followTouchTarget(event.target),
    };
};

const onTouchMove = (event: TouchEvent) => {
    const s = session;
    const touch = s && findTouch(event.changedTouches, s.touchId);
    if (!s || !touch || s.finished) return;
    s.x = touch.clientX;
    s.y = touch.clientY;
    if (!s.active) {
        if (Math.hypot(s.x - s.startX, s.y - s.startY) > MOVE_TOLERANCE_PX) reset();
        return;
    }
    event.preventDefault();
    updateTarget(s);
};

const onTouchEnd = (event: TouchEvent) => {
    const s = session;
    const touch = s && findTouch(event.changedTouches, s.touchId);
    if (!s || !touch) return;
    if (s.active) {
        event.preventDefault();
        if (!s.finished) {
            s.x = touch.clientX;
            s.y = touch.clientY;
            finish(s, event.type === 'touchend');
        }
    }
    reset();
};

const onDetachedTargetTouch = (event: Event) => {
    if ((event.currentTarget as Node).isConnected) return;
    if (event.type === 'touchmove') onTouchMove(event as TouchEvent);
    else onTouchEnd(event as TouchEvent);
};

const TOUCH_TARGET_EVENTS = ['touchmove', 'touchend', 'touchcancel'];

const followTouchTarget = (target: EventTarget | null) => {
    if (!target) return () => {};
    TOUCH_TARGET_EVENTS.forEach((type) => target.addEventListener(type, onDetachedTargetTouch, { passive: false }));
    return () => TOUCH_TARGET_EVENTS.forEach((type) => target.removeEventListener(type, onDetachedTargetTouch));
};

const onPointerEnd = (event: PointerEvent) => {
    const s = session;
    if (!s?.active || s.finished || event.pointerType !== 'touch') return;
    s.x = event.clientX;
    s.y = event.clientY;
    finish(s, event.type === 'pointerup');
};

const blockNativeTouchDrag = (event: Event) => {
    if (!session || !event.isTrusted) return;
    event.preventDefault();
    event.stopImmediatePropagation();
};

export const installTouchDrag = () => {
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: false });
    window.addEventListener('touchcancel', onTouchEnd, { passive: false });
    window.addEventListener('pointerup', onPointerEnd, true);
    window.addEventListener('pointercancel', onPointerEnd, true);
    window.addEventListener('dragstart', blockNativeTouchDrag, true);
    window.addEventListener('contextmenu', blockNativeTouchDrag, true);
};
