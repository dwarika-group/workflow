import { PRESENCE_REFRESH_MS } from 'utils/presence';

let now = Date.now();
const listeners = new Set<() => void>();
let stop: (() => void) | undefined;

const tick = () => {
    now = Date.now();
    listeners.forEach((listener) => listener());
};

const start = () => {
    const timer = window.setInterval(tick, PRESENCE_REFRESH_MS);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
        window.clearInterval(timer);
        window.removeEventListener('focus', tick);
        document.removeEventListener('visibilitychange', tick);
    };
};

export const subscribePresenceClock = (listener: () => void) => {
    if (listeners.size === 0) {
        now = Date.now();
        stop = start();
    }
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
            stop?.();
            stop = undefined;
        }
    };
};

export const readPresenceClock = () => now;
