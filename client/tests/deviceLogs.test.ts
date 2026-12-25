import { describe, expect, it } from 'vitest';
import { appendDeviceLogLines, DEVICE_LOG_LINES_MAX } from 'features/attendance/devices/deviceLogs';

describe('device log lines', () => {
    it('appends incoming lines in order', () => {
        expect(appendDeviceLogLines(['a'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    });

    it('keeps only the newest lines', () => {
        const old = Array.from({ length: DEVICE_LOG_LINES_MAX }, (_, i) => `old ${i}`);
        const next = appendDeviceLogLines(old, ['new 1', 'new 2']);
        expect(next).toHaveLength(DEVICE_LOG_LINES_MAX);
        expect(next[0]).toBe('old 2');
        expect(next.slice(-2)).toEqual(['new 1', 'new 2']);
    });
});
