import { nextZonedMidnight, zonedDateParts } from 'util/timezone.util';

type SubscriberFn = () => unknown;

const subscribers = new Set<SubscriberFn>();
let initialized = false;
const startedAt = Date.now();
let lastDispatchAt: number | null = null;

// The hourly dispatch counts as stalled once it is an hour late.
const DISPATCH_STALL_MS = 2 * 60 * 60 * 1000;

const millis = (): number => {
    const now = new Date();
    return (60 - now.getMinutes()) * 60 * 1000 - now.getSeconds() * 1000 - now.getMilliseconds();
};

const dispatch = (): void => {
    lastDispatchAt = Date.now();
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

/** Whether the hourly jobs have run on schedule, counting from start-up before the first run. */
export const jobsHealthy = (): boolean => Date.now() - (lastDispatchAt ?? startedAt) <= DISPATCH_STALL_MS;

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

export const JOB_RETRY_MS = 60_000;

export const scheduleByDeadline = (
    run: () => Promise<number>,
    onError: (error: unknown) => void,
    maxDelayMs = 2_147_483_647,
): (() => void) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let rescanRequested = false;

    const wake = () => {
        if (running) {
            rescanRequested = true;
            return;
        }
        clearTimeout(timer);
        running = true;
        void run()
            .catch((error: unknown) => {
                onError(error);
                return Date.now() + JOB_RETRY_MS;
            })
            .then((nextAt) => {
                running = false;
                if (rescanRequested) {
                    rescanRequested = false;
                    wake();
                } else {
                    const wait = Math.max(0, Math.min(nextAt - Date.now(), maxDelayMs));
                    timer = setTimeout(wake, wait);
                }
            });
    };

    return wake;
};

export const scheduleDailyAtMidnight = (
    run: () => Promise<number | void>,
    onError: (error: unknown) => void,
    timeZone?: string,
): (() => void) => {
    let nextAt: number | undefined;
    return scheduleByDeadline(async () => {
        const now = new Date();
        if (nextAt === undefined) {
            const { hour, minute } = zonedDateParts(now, timeZone);
            nextAt = hour === 0 && minute === 0 ? now.getTime() : nextZonedMidnight(now, timeZone).getTime();
        }
        if (now.getTime() < nextAt) return nextAt;

        nextAt = (await run()) ?? nextZonedMidnight(undefined, timeZone).getTime();
        return nextAt;
    }, onError);
};
