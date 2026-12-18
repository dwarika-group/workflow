import { prisma } from 'config/database.config';
import { emitPerformanceEvent } from 'modules/performance/performance.socket';
import { err } from 'util/errors.util';
import { toZonedUTCDay, fromZonedWallClock } from 'util/timezone.util';
import { searchKeywords, matchesSearchFields } from 'util/searchMatch';
import { chainlistDateSearchFields } from 'util/chainlistSearch';
import { PERFORMANCE_TIME_ZONE } from 'modules/performance/performance.constants';
import { isChainlistTaskLate, isChecklistTaskLate } from 'modules/performance/performance.model';
import { dropCachedPattern } from 'util/cacheBuild.util';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import { findEmployeeBasic, findReportTasks, findReportTasksByIds, type ReportTasks } from './disputes.model';
import { shapeChainlistDispute, shapeChecklistDispute } from './disputes.view';
import type { DisputesListResult, ShapedDispute } from './disputes.types';
import {
    DISPUTE_ITEM_KEY,
    DISPUTES_EMPLOYEE_PATTERNS,
    DISPUTES_LIST_KEY,
    DISPUTES_SEARCH_KEY,
} from './disputes.constants';

const shortDate = new Intl.DateTimeFormat('en-US', {
    timeZone: PERFORMANCE_TIME_ZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
});

type DisputeOrder = 'NEWEST' | 'OLDEST';

const dayRange = (from: Date, to: Date) => {
    const start = toZonedUTCDay(from, PERFORMANCE_TIME_ZONE);
    const end = toZonedUTCDay(to, PERFORMANCE_TIME_ZONE);
    if (start > end) throw err('End date is before start.', 422);
    return { start, end, from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
};

const shapeDisputes = (employeeId: string, { checklistTasks, chainlistTasks }: ReportTasks): ShapedDispute[] => [
    ...checklistTasks.map((task) => shapeChecklistDispute(task, employeeId)),
    ...chainlistTasks.map((task) => shapeChainlistDispute(task, employeeId)),
];

const asDispute = (row: ShapedDispute) => row;

const loadDisputes = async (
    employeeId: string,
    { start, end }: { start: Date; end: Date },
    order: DisputeOrder,
    keepAll: boolean,
): Promise<ShapedDispute[]> => {
    if (!(await findEmployeeBasic(employeeId))) throw err('Employee could not be found.', 404);
    const next = new Date(end);
    next.setUTCDate(next.getUTCDate() + 1);
    const { checklistTasks, chainlistTasks } = await findReportTasks(
        employeeId,
        { start, end },
        {
            start: fromZonedWallClock(start, PERFORMANCE_TIME_ZONE),
            end: new Date(fromZonedWallClock(next, PERFORMANCE_TIME_ZONE).getTime() - 1),
        },
    );
    const rows = shapeDisputes(employeeId, {
        checklistTasks: keepAll
            ? checklistTasks
            : checklistTasks.filter((task) => !task.completed_at || isChecklistTaskLate(task)),
        chainlistTasks: keepAll
            ? chainlistTasks
            : chainlistTasks.filter((task) => !task.completed_at || isChainlistTaskLate(task)),
    });
    const direction = order === 'OLDEST' ? 1 : -1;
    return rows.sort(
        (a, b) => direction * (a.planned_at.getTime() - b.planned_at.getTime() || a.id.localeCompare(b.id)),
    );
};

const matchDisputes = async (employeeId: string, rows: ShapedDispute[], terms: readonly string[]) => {
    const people = await prisma.employee.findMany({
        where: { id: { in: [...new Set([employeeId, ...rows.map(({ doer_id }) => doer_id)])] } },
        select: { id: true, name: true, designation: true, department: true },
    });
    const byId = new Map(people.map(({ id, name, designation, department }) => [id, [name, designation, department]]));
    return rows.filter((row) => {
        const name = byId.get(row.doer_id)?.[0] ?? 'Unknown employee';
        const title = row.step_number == null ? row.name : `#${row.serial_number}/Step ${row.step_number}: ${row.name}`;
        return matchesSearchFields(terms, [
            title,
            row.source,
            `${row.source}/${name}`,
            row.status,
            row.serial_number,
            row.step_number,
            ...chainlistDateSearchFields(row.planned_at, PERFORMANCE_TIME_ZONE),
            shortDate.format(row.planned_at).replace(',', ''),
            byId.get(row.doer_id),
            byId.get(employeeId),
        ]);
    });
};

const disputesPage = async (employeeId: string, idsKey: string, page: number, load: () => Promise<ShapedDispute[]>) => {
    const { items, pagination } = await cacheAsideList({
        idsKey,
        itemKey: (id) => DISPUTE_ITEM_KEY(employeeId, id),
        page,
        rebuild: load,
        fetchMissing: async (ids) => shapeDisputes(employeeId, await findReportTasksByIds(ids)),
        shape: asDispute,
    });
    return { disputes: items, pagination };
};

export const listDisputes = (
    employeeId: string,
    from: Date,
    to: Date,
    page: number,
    order: DisputeOrder,
): Promise<DisputesListResult> => {
    const range = dayRange(from, to);
    return disputesPage(employeeId, DISPUTES_LIST_KEY(employeeId, range.from, range.to, order), page, () =>
        loadDisputes(employeeId, range, order, false),
    );
};

export const searchDisputes = async (
    employeeId: string,
    from: Date,
    to: Date,
    q: string,
    page: number,
    order: DisputeOrder,
): Promise<DisputesListResult> => {
    const range = dayRange(from, to);
    const terms = searchKeywords(q);
    if (!terms.length) return { disputes: [], pagination: EMPTY_PAGE };
    return disputesPage(
        employeeId,
        DISPUTES_SEARCH_KEY(employeeId, range.from, range.to, order, terms),
        page,
        async () => matchDisputes(employeeId, await loadDisputes(employeeId, range, order, true), terms),
    );
};

export const invalidateDisputes = async (employeeId: string): Promise<void> => {
    await Promise.all(DISPUTES_EMPLOYEE_PATTERNS(employeeId).map(dropCachedPattern));
    await emitPerformanceEvent(employeeId, 'performance:disputes:invalidate', { employee_id: employeeId });
};
