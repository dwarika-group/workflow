const INTENT_WINDOW_MS = 5_000;
let lastIntentAt = -Infinity;

export const markForegroundIntent = (now: number) => {
    lastIntentAt = now;
};

export const hasRecentForegroundIntent = () =>
    globalThis.document?.visibilityState !== 'hidden' && Date.now() - lastIntentAt < INTENT_WINDOW_MS;
