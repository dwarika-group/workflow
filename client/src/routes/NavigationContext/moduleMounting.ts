import type { ModuleId } from './NavigationContext.types';

export const ALWAYS_MOUNTED_MODULES: ModuleId[] = ['EMPLOYEES', 'TIMETABLES'];

export const shouldMountModule = (id: ModuleId, page: ModuleId, heldModules: ModuleId[]): boolean =>
    page === id || ALWAYS_MOUNTED_MODULES.includes(id) || heldModules.includes(id);
