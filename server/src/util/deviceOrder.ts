export type DeviceNameOrder = 'ASC' | 'DSC';

export function sortDevicesByName<T extends { id: string; name: string }>(
    rows: readonly T[],
    order: DeviceNameOrder = 'ASC',
): T[] {
    const direction = order === 'DSC' ? -1 : 1;
    return [...rows].sort((a, b) => direction * (a.name.localeCompare(b.name) || a.id.localeCompare(b.id)));
}
