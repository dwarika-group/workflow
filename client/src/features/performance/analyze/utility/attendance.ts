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
