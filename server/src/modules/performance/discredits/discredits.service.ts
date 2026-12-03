import { invalidateAnalyze } from '../analyze/analyze.service';
import { redisRecord } from 'config/redisRecord.config';
import { redis, jitter, dropByPattern } from 'config/cache.config';
import { matchesSearch, buildYearWhere, getDateTokens, searchKeywords } from 'util/search.util';
import { err } from 'util/errors.util';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import {
    DISCREDIT_IDS_KEY,
    DISCREDIT_KEY,
    REDIS_TTL,
    PAGE_SIZE,
    SEARCH_IDS_KEY,
    SEARCH_EMPLOYEE_PATTERN,
} from './discredits.constants';
import type { DiscreditRow } from './discredits.model';
import type {
    CreateItem,
    ModifyBody,
    SearchQuery,
    ShapedDiscredit,
    DiscreditListResult,
    WithdrawResult,
} from './discredits.types';
import {
    createDiscreditRows,
    deleteDiscreditRow,
    findAllByEmployee,
    findByEmployeeAndYear,
    findByIds,
    findEmployeesBasic,
    findForModify,
    findForWithdraw,
    runTransaction,
    updateDiscreditRow,
} from './discredits.model';
import { shapeDiscredit } from './discredits.view';

const dropSearchCache = async (employeeId: string): Promise<void> => {
    await dropByPattern(SEARCH_EMPLOYEE_PATTERN(employeeId));
};

export const listDiscredits = async (targetId: string, page: number = 1): Promise<DiscreditListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: DISCREDIT_IDS_KEY(targetId),
        itemKey: DISCREDIT_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const rows = await findAllByEmployee(targetId);
            return { ids: rows.map((d) => d.id), rows };
        },
        fetchMissing: findByIds,
        shape: shapeDiscredit,
    });
    return { discredits: items, pagination };
};

export const createDiscredits = async (items: CreateItem[]): Promise<ShapedDiscredit[]> => {
    const discredits = await runTransaction(async (tx) => {
        const uniqueEmployeeIds = [...new Set(items.map((i) => i.employee_id))];
        const employees = await findEmployeesBasic(uniqueEmployeeIds, tx);
        const employeeById = new Map(employees.map((e) => [e.id, e]));

        for (const { employee_id } of items) {
            const employee = employeeById.get(employee_id);
            if (!employee) throw err('Employee could not be found.', 404);
            if (employee.deleted_at) throw err('Employee account is deactivated.', 409);
        }

        return createDiscreditRows(
            items.map(({ employee_id, note, points }) => ({ employee_id, note, points })),
            tx,
        );
    });

    const employeeIds = [...new Set(discredits.map((d) => d.employee_id))];
    await Promise.all(
        employeeIds.flatMap((id) => [redis.del(DISCREDIT_IDS_KEY(id)), dropSearchCache(id), invalidateAnalyze(id)]),
    );

    return discredits.map(shapeDiscredit);
};

export const modifyDiscredit = async (
    id: string,
    userId: string,
    { note, points }: ModifyBody,
): Promise<ShapedDiscredit> => {
    const existing = await findForModify(id);
    if (!existing) throw err('Discredit entry not found.', 404);

    const discredit = await updateDiscreditRow(id, { note, points });

    const shaped = shapeDiscredit(discredit);
    await Promise.all([
        redisRecord.set(DISCREDIT_KEY(id), shaped, jitter(REDIS_TTL)),
        dropSearchCache(existing.employee_id),
        invalidateAnalyze(existing.employee_id),
    ]);
    return shaped;
};

export const withdrawDiscredit = async (id: string): Promise<WithdrawResult> => {
    const existing = await findForWithdraw(id);
    if (!existing) throw err('Discredit entry not found.', 404);

    await deleteDiscreditRow(id);

    await Promise.all([
        redis.del(DISCREDIT_IDS_KEY(existing.employee_id)),
        redis.del(DISCREDIT_KEY(id)),
        dropSearchCache(existing.employee_id),
        invalidateAnalyze(existing.employee_id),
    ]);

    return { employee_id: existing.employee_id };
};

const matchesTerm = (d: DiscreditRow, term: readonly string[]): boolean =>
    matchesSearch(term, d.note, d.employee.name, getDateTokens(d.created_at));

export const searchDiscredits = async (
    targetId: string,
    q: string,
    page: number = 1,
    order: SearchQuery['order'] = 'NEWEST',
    year: number | null = null,
): Promise<DiscreditListResult> => {
    const term = searchKeywords(q);
    if (!term.length)
        return {
            discredits: [],
            pagination: EMPTY_PAGE,
        };

    const { items, pagination } = await cacheAsideList({
        idsKey: SEARCH_IDS_KEY(targetId, term.join(' '), order, year),
        itemKey: DISCREDIT_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const where = { employee_id: targetId, ...buildYearWhere(year) };
            const all = await findByEmployeeAndYear(where, order);
            return {
                ids: all.filter((d) => matchesTerm(d, term)).map((d) => d.id),
                rows: all,
            };
        },
        fetchMissing: findByIds,
        shape: shapeDiscredit,
    });
    return { discredits: items, pagination };
};
