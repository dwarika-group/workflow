import { dropCached, dropCachedPattern } from 'util/cacheBuild.util';
import { dropCachedItems, storeCachedItems } from 'util/cacheItems.util';
import { err } from 'util/errors.util';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import { searchKeywords } from 'util/searchMatch';
import type { CreateItem, ModifyBody, SearchQuery } from './discredits.validation';
import {
    DISCREDIT_ITEM_KEY,
    DISCREDIT_ORDERS,
    DISCREDITS_EMPLOYEE_SEARCH_PATTERN,
    DISCREDITS_LIST_KEY,
    DISCREDITS_SEARCH_KEY,
} from './discredits.constants';
import {
    createDiscreditRows,
    deleteDiscreditRows,
    findDiscreditBasic,
    findDiscredits,
    findDiscreditsByIds,
    findEmployeesBasic,
    runTransaction,
    updateDiscreditRow,
    type DiscreditRow,
} from './discredits.model';

type Order = SearchQuery['order'];

const asDiscredit = (row: DiscreditRow) => row;

const discreditsPage = async (idsKey: string, page: number, load: () => Promise<DiscreditRow[]>) => {
    const { items, pagination } = await cacheAsideList<DiscreditRow, DiscreditRow>({
        idsKey,
        itemKey: DISCREDIT_ITEM_KEY,
        page,
        rebuild: load,
        fetchMissing: findDiscreditsByIds,
        shape: asDiscredit,
    });
    return { discredits: items, pagination };
};

export const listDiscredits = (deducteeId: string, page: number, order: Order) =>
    discreditsPage(DISCREDITS_LIST_KEY(deducteeId, order), page, () => findDiscredits(deducteeId, order));

export const searchDiscredits = async (deducteeId: string, q: string, page: number, order: Order) => {
    const terms = searchKeywords(q);
    if (!terms.length) return { discredits: [], pagination: EMPTY_PAGE };
    return discreditsPage(DISCREDITS_SEARCH_KEY(deducteeId, order, terms), page, () =>
        findDiscredits(deducteeId, order, terms),
    );
};

const dropDeducteeSearches = (deducteeId: string) => dropCachedPattern(DISCREDITS_EMPLOYEE_SEARCH_PATTERN(deducteeId));

const dropDeducteeLists = (deducteeId: string) =>
    Promise.all([
        dropCached(DISCREDIT_ORDERS.map((order) => DISCREDITS_LIST_KEY(deducteeId, order))),
        dropDeducteeSearches(deducteeId),
    ]);

export const createDiscredits = async (items: Omit<CreateItem, 'deductor_id'>[], deductorId: string) => {
    const deducteeIds = [...new Set(items.map(({ deductee_id }) => deductee_id))];
    const discredits = await runTransaction(async (tx) => {
        const employees = new Map(
            (await findEmployeesBasic(deducteeIds, tx)).map((employee) => [employee.id, employee]),
        );
        for (const id of deducteeIds) {
            const employee = employees.get(id);
            if (!employee) throw err('Employee no longer exists.', 409);
            if (employee.deleted_at) throw err('Employee account is deactivated.', 409);
        }
        return createDiscreditRows(
            items.map((item) => ({ ...item, deductor_id: deductorId })),
            tx,
        );
    });
    await Promise.all([
        ...deducteeIds.map(dropDeducteeLists),
        storeCachedItems(DISCREDIT_ITEM_KEY, discredits, asDiscredit),
    ]);
    return discredits;
};

export const modifyDiscredit = async (id: string, input: ModifyBody) => {
    const discredit = await updateDiscreditRow(id, input).catch((error: unknown) => {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
            throw err('Discredit no longer exists.', 409);
        }
        throw error;
    });
    await Promise.all([
        storeCachedItems(DISCREDIT_ITEM_KEY, [discredit], asDiscredit),
        dropDeducteeSearches(discredit.deductee_id),
    ]);
    return discredit;
};

export const withdrawDiscredit = async (id: string): Promise<{ deductee_id: string } | null> => {
    const discredit = await findDiscreditBasic(id);
    if (!discredit || !(await deleteDiscreditRows(id)).count) return null;
    await Promise.all([dropCachedItems(DISCREDIT_ITEM_KEY, [id]), dropDeducteeLists(discredit.deductee_id)]);
    return discredit;
};
