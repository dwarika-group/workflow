import { redisRecord } from 'config/redisRecord.config';
import { jitter } from 'config/cache.config';
import { dropCached, dropCachedPattern } from 'util/cacheBuild.util';
import { EMPLOYEE_DETAIL_KEY, EMPLOYEE_ITEM_KEY, EMPLOYEES_SEARCH_PATTERN, REDIS_TTL } from './employees.constants';
import { findRegistryByIds, type RegistryEmployeeRow } from './employees.model';
import { shapeListEmployee } from './employees.view';

const cacheEmployeeItem = (row: RegistryEmployeeRow) =>
    redisRecord.set(EMPLOYEE_ITEM_KEY(row.id), shapeListEmployee(row), jitter(REDIS_TTL));

export const dropEmployeeSearches = (): Promise<void> => dropCachedPattern(EMPLOYEES_SEARCH_PATTERN);

export const refreshEmployeeCache = async (id: string): Promise<void> => {
    await dropCached([EMPLOYEE_ITEM_KEY(id), EMPLOYEE_DETAIL_KEY(id)]);
    const [row] = await findRegistryByIds([id]);
    await Promise.all([row ? cacheEmployeeItem(row) : undefined, dropEmployeeSearches()]);
};
