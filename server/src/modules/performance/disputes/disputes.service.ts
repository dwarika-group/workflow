import { getCacheRevision } from 'config/cache.config';
import { PROJECT_LIST_REVISION_KEY } from 'modules/pipelines/projects/projects.constants';
import { TIMELINE_BLUEPRINT_REVISION_KEY } from 'modules/chainlists/timeline/timeline.constants';
import { prisma } from 'config/database.config';
import { emitPerformanceEvent } from 'modules/performance/performance.socket';
import { err } from 'util/errors.util';
import { toZonedUTCDay, fromZonedWallClock } from 'util/timezone.util';
import { checklistSearchKeywords, matchesChecklistSearch } from 'util/checklistSearch';
import { chainlistDateSearchFields } from 'util/chainlistSearch';
import { PERFORMANCE_TIME_ZONE } from 'modules/performance/performance.constants';
import { isChainlistTaskLate, isChecklistTaskLate } from 'modules/performance/performance.model';
import { invalidatePerformanceList, loadPerformanceList } from 'modules/performance/performance.list';
import { findEmployeeBasic, findReportTasks } from './disputes.model';
import { shapeChainlistDispute, shapeChecklistDispute } from './disputes.view';
import type { DisputesListResult } from './disputes.types';

const shortDate = new Intl.DateTimeFormat('en-US', {
    timeZone: PERFORMANCE_TIME_ZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
});

export const listDisputes = async (
    employeeId: string,
    from: Date,
    to: Date,
    page = 1,
    order: 'NEWEST' | 'OLDEST' = 'NEWEST',
    q?: string,
): Promise<DisputesListResult> => {
    const start = toZonedUTCDay(from, PERFORMANCE_TIME_ZONE);
    const end = toZonedUTCDay(to, PERFORMANCE_TIME_ZONE);
    if (start > end) throw err('The end date must be on or after the start date.', 422);
    const terms = q === undefined ? undefined : checklistSearchKeywords(q);
    const metadata = await Promise.all([
        getCacheRevision(PROJECT_LIST_REVISION_KEY),
        getCacheRevision(TIMELINE_BLUEPRINT_REVISION_KEY),
    ]);
    const { items, pagination } = await loadPerformanceList(
        'disputes',
        employeeId,
        `${start.toISOString()}:${end.toISOString()}:${metadata.join(':')}${terms ? ':include-completed' : ''}`,
        order,
        page,
        terms,
        async () => {
            if (terms?.length === 0) return [];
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
            const checklist = terms
                ? checklistTasks
                : checklistTasks.filter((task) => !task.completed_at || isChecklistTaskLate(task));
            const chainlist = terms
                ? chainlistTasks
                : chainlistTasks.filter((task) => !task.completed_at || isChainlistTaskLate(task));
            const rows = [
                ...checklist.map((task) => shapeChecklistDispute(task, employeeId)),
                ...chainlist.map((task) => shapeChainlistDispute(task, employeeId)),
            ];
            const direction = order === 'OLDEST' ? 1 : -1;
            rows.sort(
                (a, b) => direction * (a.planned_at.getTime() - b.planned_at.getTime() || a.id.localeCompare(b.id)),
            );
            if (!terms) return rows;

            const people = await prisma.employee.findMany({
                where: { id: { in: [...new Set([employeeId, ...rows.map(({ doer_id }) => doer_id)])] } },
                select: { id: true, name: true, designation: true, department: true },
            });
            const byId = new Map(
                people.map(({ id, name, designation, department }) => [id, [name, designation, department]]),
            );
            return rows.filter((row) => {
                const name = byId.get(row.doer_id)?.[0] ?? 'Unknown employee';
                const title =
                    row.step_number == null ? row.name : `#${row.serial_number}/Step ${row.step_number}: ${row.name}`;
                return matchesChecklistSearch(terms, [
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
        },
    );
    return { disputes: items, pagination };
};

export const invalidateDisputes = async (employeeId: string): Promise<void> => {
    await invalidatePerformanceList('disputes', employeeId);
    await emitPerformanceEvent(employeeId, 'performance:disputes:invalidate', { employee_id: employeeId });
};
