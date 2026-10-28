export function formatDur(totalMin: number): string {
    const h = Math.floor(totalMin / 60);
    const m = Math.round(totalMin % 60);
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
}
