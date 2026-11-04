import type { ModuleId } from 'routes/NavigationContext';

export const restoreDestination = (module: ModuleId | undefined, page: ModuleId): ModuleId | null =>
    module && module !== page ? module : null;

export const heldModulesOf = (holds: Record<string, ModuleId>): ModuleId[] => [...new Set(Object.values(holds))];
