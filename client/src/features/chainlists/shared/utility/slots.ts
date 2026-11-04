import { ScopedKey, STORAGE_KEY_PREFIX, safeGet, safeSet } from 'hooks/useLocalStorage';

function chainlistSlotsKey(employeeId: string): string {
    return `${STORAGE_KEY_PREFIX}:${employeeId}:${ScopedKey.tab.chainlist}:slots`;
}

function getChainlistSlots(employeeId: string): Record<number, string> {
    const raw = safeGet(chainlistSlotsKey(employeeId), '');
    if (!raw) return {};
    try {
        return JSON.parse(raw) as Record<number, string>;
    } catch {
        return {};
    }
}

let keepSavedSlots = false;

export function keepChainlistSlots(keep: boolean): void {
    keepSavedSlots = keep;
}

export function setChainlistSlot(employeeId: string, position: number, projectId: string | null): void {
    if (!projectId && keepSavedSlots) return;
    const slots = getChainlistSlots(employeeId);
    if (projectId) slots[position] = projectId;
    else delete slots[position];
    safeSet(chainlistSlotsKey(employeeId), JSON.stringify(slots));
}

export function restoreChainlistSlots(employeeId: string, max: number): string[] {
    const saved = getChainlistSlots(employeeId);
    const projectIds = Object.values(saved).slice(0, max);
    const compact = Object.fromEntries(projectIds.map((projectId, position) => [position, projectId]));
    if (JSON.stringify(compact) !== JSON.stringify(saved))
        safeSet(chainlistSlotsKey(employeeId), JSON.stringify(compact));
    return projectIds;
}
