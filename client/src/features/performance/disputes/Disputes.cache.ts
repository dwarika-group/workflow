import type { Dayjs } from 'dayjs';
import dayjs from 'utils/dayjs';
import { TIMEZONE } from 'config/env';
import { computeEndDate } from 'features/performance/analyze/utility/ranges';
import type { RangeValue } from 'features/performance/analyze/utility/ranges';
import { mergeRecords, reconcileRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { DisputeItem } from 'features/performance/shared/service/PerformanceService';
import type { TimeOrder } from 'utils/sortOrder';

export const DISPUTES_STORE: IndexedDbStore = 'ListPerformanceDisputes';

export interface StoredDispute extends Omit<DisputeItem, 'id'> {
    id: string;
    task_id: string;
    employee_id: string;
    created_at: number;
    updated_at: number;
}

export interface DisputeScope {
    employeeId: string;
    from: string;
    to: string;
}

export const disputeScope = (employeeId: string, range: RangeValue, date: Dayjs): DisputeScope => ({
    employeeId,
    from: dayjs(date).format('YYYY-MM-DD'),
    to: computeEndDate(range, dayjs(date)).format('YYYY-MM-DD'),
});

const plannedDay = (plannedAt: string) => dayjs(plannedAt).tz(TIMEZONE).format('YYYY-MM-DD');

const inScope =
    ({ employeeId, from, to }: DisputeScope) =>
    (record: StoredDispute) => {
        if (record.employee_id !== employeeId) return false;
        const day = plannedDay(record.planned_at);
        return day >= from && day <= to;
    };

export const storeDisputes = (ownerId: string, scope: DisputeScope, disputes: DisputeItem[], replace: boolean) => {
    const records = disputes.map(({ id, ...dispute }) => ({
        ...dispute,
        id: `${scope.employeeId}:${id}`,
        task_id: id,
        employee_id: scope.employeeId,
    }));
    return replace
        ? reconcileRecords<StoredDispute>(ownerId, DISPUTES_STORE, records, inScope(scope))
        : mergeRecords<StoredDispute>(ownerId, DISPUTES_STORE, records);
};

export const scopedDisputes = (
    records: readonly StoredDispute[],
    scope: DisputeScope,
    order: TimeOrder,
): DisputeItem[] => {
    const direction = order === 'OLD' ? 1 : -1;
    return records
        .filter(inScope(scope))
        .sort(
            (a, b) =>
                direction * (Date.parse(a.planned_at) - Date.parse(b.planned_at) || a.task_id.localeCompare(b.task_id)),
        )
        .map(({ task_id, employee_id: _employeeId, created_at: _createdAt, updated_at: _updatedAt, ...dispute }) => ({
            ...dispute,
            id: task_id,
        }));
};
