import { describe, expect, it } from 'vitest';
import dayjs from 'utils/dayjs';
import {
    TIMELINE_DATE_FORMAT,
    formatTimelineDate,
    isAfterInstant,
} from 'features/chainlists/timeline/series/ProjectTaskRow.model';

describe('formatTimelineDate', () => {
    it('matches dayjs for instants across a whole year, including hour and day boundaries', () => {
        const start = Date.parse('2026-01-01T00:00:00.000Z');
        for (let i = 0; i < 2000; i++) {
            const iso = new Date(start + i * 4_373_000 + (i % 7) * 59_000).toISOString();
            expect(formatTimelineDate(iso), iso).toBe(dayjs(iso).format(TIMELINE_DATE_FORMAT));
        }
    });

    it('rolls over to the next day at local midnight', () => {
        const zoned = dayjs('2026-10-01T18:30:00.000Z').format(TIMELINE_DATE_FORMAT);
        expect(formatTimelineDate('2026-10-01T18:30:00.000Z')).toBe(zoned);
        expect(formatTimelineDate('2026-10-01T18:29:00.000Z')).toBe(
            dayjs('2026-10-01T18:29:00.000Z').format(TIMELINE_DATE_FORMAT),
        );
    });

    it('accepts explicit offsets and Date objects', () => {
        expect(formatTimelineDate('2026-10-01T10:00:00+05:30')).toBe(
            dayjs('2026-10-01T10:00:00+05:30').format(TIMELINE_DATE_FORMAT),
        );
        const date = new Date('2026-03-04T05:06:00.000Z');
        expect(formatTimelineDate(date)).toBe(dayjs(date).format(TIMELINE_DATE_FORMAT));
    });

    it('falls back to dayjs for a timestamp without an offset', () => {
        expect(formatTimelineDate('2026-10-01T09:05:00')).toBe(
            dayjs('2026-10-01T09:05:00').format(TIMELINE_DATE_FORMAT),
        );
    });

    it('shows a dash for no date', () => {
        expect(formatTimelineDate(null)).toBe('--/-- --:--');
    });
});

describe('isAfterInstant', () => {
    it('compares real instants, whatever offset they are written in', () => {
        expect(isAfterInstant('2026-10-01T10:00:01.000Z', '2026-10-01T10:00:00.000Z')).toBe(true);
        expect(isAfterInstant('2026-10-01T10:00:00.000Z', '2026-10-01T10:00:00.000Z')).toBe(false);
        expect(isAfterInstant('2026-10-01T09:00:00.000Z', '2026-10-01T10:00:00.000Z')).toBe(false);
        expect(isAfterInstant('2026-10-01T10:00:00+05:30', '2026-10-01T04:30:00.000Z')).toBe(false);
        expect(isAfterInstant('2026-10-01T10:00:00+05:30', '2026-10-01T04:29:00.000Z')).toBe(true);
    });

    it('agrees with dayjs isAfter', () => {
        const pairs: [string, string][] = [
            ['2026-10-02T00:00:00.000Z', '2026-10-01T23:59:59.000Z'],
            ['2026-10-01T05:00:00.000Z', '2026-10-01T05:00:00.000Z'],
            ['2026-09-30T05:00:00.000Z', '2026-10-01T05:00:00.000Z'],
        ];
        for (const [a, b] of pairs) expect(isAfterInstant(a, b)).toBe(dayjs(a).isAfter(dayjs(b)));
    });
});
