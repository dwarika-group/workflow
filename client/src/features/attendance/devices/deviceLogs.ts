export const DEVICE_LOG_LINES_MAX = 1000;
export const DEVICE_LOGS_WATCH_TIMEOUT_MS = 8_000;

export const appendDeviceLogLines = (lines: readonly string[], incoming: readonly string[]): string[] => {
    const next = [...lines, ...incoming];
    return next.length > DEVICE_LOG_LINES_MAX ? next.slice(next.length - DEVICE_LOG_LINES_MAX) : next;
};
