import { isChainlistTaskLate, isChecklistTaskLate } from 'modules/performance/performance.model';
import type { ChecklistReportRow, ChainlistReportRow } from './disputes.model';

type Status = 'PENDING' | 'DELAYED' | 'COMPLETED';

const CHECKLISTS = 'Checklists';
const CHAINLISTS = 'Chainlists';

const checklistSource = (t: ChecklistReportRow, employeeId: string): string => {
    if (t.doer_id !== employeeId) return `${CHECKLISTS}/Delegated`;
    return t.repeating_id ? `${CHECKLISTS}/Repeating` : `${CHECKLISTS}/Unplanned`;
};

const disputeStatus = (completedAt: Date | null, isLate: boolean): Status => {
    if (!completedAt) return 'PENDING';
    return isLate ? 'DELAYED' : 'COMPLETED';
};

export const shapeChecklistDispute = (t: ChecklistReportRow, employeeId: string) => ({
    id: t.id,
    name: t.name,
    doer_id: t.doer_id,
    serial_number: null,
    step_number: null,
    source: checklistSource(t, employeeId),
    planned_at: t.planned_at,
    status: disputeStatus(t.completed_at, isChecklistTaskLate(t)),
});

export const shapeChainlistDispute = (t: ChainlistReportRow, employeeId: string) => ({
    id: t.id,
    name: t.step.name,
    doer_id: t.doer_id ?? employeeId,
    serial_number: t.row.serial_number,
    step_number: t.step.position + 1,
    source: `${CHAINLISTS}/${t.blueprint.name}/${t.project.name}`,
    planned_at: t.planned_at!,
    status: disputeStatus(t.completed_at, isChainlistTaskLate(t)),
});
