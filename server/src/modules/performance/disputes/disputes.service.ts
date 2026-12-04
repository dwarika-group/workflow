import { redisRecord } from 'config/redisRecord.config';
import { jitter, singleFlight, dropByPattern } from 'config/cache.config';
import { err } from 'util/errors.util';
import { toZonedUTCDay, toZonedUTCDayEnd } from 'util/timezone.util';
import { isChainlistTaskLate, isChecklistTaskLate } from 'modules/performance/performance.model';
import { REDIS_TTL, PAGE_SIZE, DISPUTES_KEY, DISPUTES_EMPLOYEE_PATTERN } from './disputes.constants';
import { findEmployeeBasic, findReportTasks } from './disputes.model';
import { shapeChainlistDispute, shapeChecklistDispute } from './disputes.view';
import type { DisputesListResult, ShapedDispute } from './disputes.types';

const buildDisputes = async (employeeId: string, start: Date, endOfDay: Date): Promise<ShapedDispute[]> => {
    const employee = await findEmployeeBasic(employeeId);
    if (!employee) throw err('Employee could not be found.', 404);

    const { checklistTasks, chainlistTasks } = await findReportTasks(employeeId, { start, end: endOfDay });

    const items = [
        ...checklistTasks
            .filter((t) => !t.completed_at || isChecklistTaskLate(t))
            .map((t) => shapeChecklistDispute(t, employeeId)),
        ...chainlistTasks.filter((t) => !t.completed_at || isChainlistTaskLate(t)).map(shapeChainlistDispute),
    ];

    items.sort((a, b) => new Date(a.planned_at).getTime() - new Date(b.planned_at).getTime());
    return items;
};

export const listDisputes = async (
    employeeId: string,
    from: Date,
    to: Date,
    page: number = 1,
): Promise<DisputesListResult> => {
    const start = toZonedUTCDay(from);
    const endOfDay = toZonedUTCDayEnd(to);
    const cacheKey = DISPUTES_KEY(employeeId, start.toISOString(), endOfDay.toISOString());

    const cached = await redisRecord.get(cacheKey);
    const cachedItems = cached ? (JSON.parse(cached) as ShapedDispute[]) : null;
    const items = cachedItems?.every((item) => 'serial_number' in item)
        ? cachedItems
        : await singleFlight(cacheKey, async () => {
              const result = await buildDisputes(employeeId, start, endOfDay);
              await redisRecord.set(cacheKey, result, jitter(REDIS_TTL));
              return result;
          });

    const total_pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    const safePage = Math.max(1, Math.min(page, total_pages));
    const pageItems = items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    return {
        disputes: pageItems,
        pagination: { current_page: safePage, total_pages, has_next: safePage < total_pages },
    };
};

export const invalidateDisputes = async (employeeId: string): Promise<void> => {
    await dropByPattern(DISPUTES_EMPLOYEE_PATTERN(employeeId));
};
