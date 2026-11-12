type SubscriberFn = () => unknown;

const subscribers = new Set<SubscriberFn>();
let initialized = false;

const millis = (): number => {
    const now = new Date();
    return (60 - now.getMinutes()) * 60 * 1000 - now.getSeconds() * 1000 - now.getMilliseconds();
};

const dispatch = (): void => {
    Promise.allSettled([...subscribers].map((fn) => Promise.resolve(fn())));
};

const init = (): void => {
    if (initialized) return;
    initialized = true;
    setTimeout(() => {
        dispatch();
        setInterval(dispatch, 60 * 60 * 1000);
    }, millis());
};

export const secondsUntilNextRun = (): number => Math.max(1, Math.floor(millis() / 1000));

export const register = (fn: SubscriberFn): (() => void) => {
    init();
    subscribers.add(fn);
    return () => subscribers.delete(fn);
};

export const interval = (ms: number, fn: () => void): (() => void) => {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
};
