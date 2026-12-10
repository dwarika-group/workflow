import { err } from 'util/errors.util';
import { checklistSearchKeywords } from 'util/checklistSearch';
import { invalidatePerformanceList, loadPerformanceList } from 'modules/performance/performance.list';
import type { CreateItem, ModifyBody, SearchQuery } from './discredits.validation';
import {
    createDiscreditRows,
    deleteDiscreditRow,
    findDiscredits,
    findEmployeesBasic,
    runTransaction,
    updateDiscreditRow,
} from './discredits.model';

const load = async (deducteeId: string, page: number, order: SearchQuery['order'], terms?: readonly string[]) => {
    const { items, pagination } = await loadPerformanceList(
        'discredits',
        deducteeId,
        'with-deductor',
        order,
        page,
        terms,
        () => (terms?.length === 0 ? Promise.resolve([]) : findDiscredits(deducteeId, order, terms)),
    );
    return { discredits: items, pagination };
};

export const listDiscredits = (deducteeId: string, page = 1, order: SearchQuery['order'] = 'NEWEST') =>
    load(deducteeId, page, order);

export const searchDiscredits = (deducteeId: string, q: string, page = 1, order: SearchQuery['order'] = 'NEWEST') =>
    load(deducteeId, page, order, checklistSearchKeywords(q));

const invalidate = (deducteeId: string) => invalidatePerformanceList('discredits', deducteeId);

export const createDiscredits = async (items: Omit<CreateItem, 'deductor_id'>[], deductorId: string) => {
    const deducteeIds = [...new Set(items.map(({ deductee_id }) => deductee_id))];
    const discredits = await runTransaction(async (tx) => {
        const employees = new Map(
            (await findEmployeesBasic(deducteeIds, tx)).map((employee) => [employee.id, employee]),
        );
        for (const id of deducteeIds) {
            const employee = employees.get(id);
            if (!employee) throw err('Employee could not be found.', 404);
            if (employee.deleted_at) throw err('Employee account is deactivated.', 409);
        }
        return createDiscreditRows(
            items.map((item) => ({ ...item, deductor_id: deductorId })),
            tx,
        );
    });
    await Promise.all(deducteeIds.map(invalidate));
    return discredits;
};

export const modifyDiscredit = async (id: string, input: ModifyBody) => {
    const discredit = await updateDiscreditRow(id, input).catch(throwIfMissing);
    await invalidate(discredit.deductee_id);
    return discredit;
};

export const withdrawDiscredit = async (id: string) => {
    const discredit = await deleteDiscreditRow(id).catch(throwIfMissing);
    await invalidate(discredit.deductee_id);
    return discredit;
};

const throwIfMissing = (error: unknown): never => {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
        throw err('Discredit entry not found.', 404);
    }
    throw error;
};
