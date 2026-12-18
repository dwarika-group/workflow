import { dropCached, dropCachedPattern } from 'util/cacheBuild.util';
import { refreshCachedItems } from 'util/cacheItems.util';
import { EMPLOYEE_DETAIL_KEY, EMPLOYEE_ITEM_KEY, EMPLOYEES_SEARCH_PATTERN } from './employees.constants';
import { findRegistryByIds } from './employees.model';
import { shapeListEmployee } from './employees.view';

export const dropEmployeeSearches = (): Promise<void> => dropCachedPattern(EMPLOYEES_SEARCH_PATTERN);

export const refreshEmployeeCache = async (id: string): Promise<void> => {
    await dropCached([EMPLOYEE_DETAIL_KEY(id)]);
    await Promise.all([
        refreshCachedItems(EMPLOYEE_ITEM_KEY, [id], findRegistryByIds, shapeListEmployee),
        dropEmployeeSearches(),
    ]);
};
