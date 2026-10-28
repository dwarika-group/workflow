function toMinutes(t: string): number {
    if (!t) return 0;
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
}

export function checkInPasses(avgTime: string, targetTime: string): number {
    return toMinutes(avgTime) <= toMinutes(targetTime) ? 1 : 0;
}

export function officeHrsPasses(avgMin: number, targetHrs: number): number {
    return avgMin >= targetHrs * 60 ? 1 : 0;
}

export function oooMinutesPasses(avgMin: number, targetMin: number): number {
    return avgMin <= targetMin ? 1 : 0;
}

export function formatDur(totalMin: number): string {
    const h = Math.floor(totalMin / 60);
    const m = Math.round(totalMin % 60);
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
}
