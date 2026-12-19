import { dropCached } from 'util/cacheBuild.util';
import { refreshCachedItems } from 'util/cacheItems.util';
import { EMPLOYEE_DETAIL_KEY, EMPLOYEE_ITEM_KEY } from './employees.constants';
import { findRegistryByIds } from './employees.model';
import { shapeListEmployee } from './employees.view';

export const refreshEmployeeCache = async (id: string): Promise<void> => {
    await dropCached([EMPLOYEE_DETAIL_KEY(id)]);
    await refreshCachedItems(EMPLOYEE_ITEM_KEY, [id], findRegistryByIds, shapeListEmployee);
};
