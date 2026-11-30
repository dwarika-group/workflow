import type { ChecklistReportRow, ChainlistReportRow } from './details.model';

type Status = 'PENDING' | 'DELAYED';

const CHECKLISTS = 'Checklists';
const CHAINLISTS = 'Chainlists';

const checklistSource = (t: ChecklistReportRow, employeeId: string): string => {
    if (t.doer_id !== employeeId) return `${CHECKLISTS}/Delegated`;
    return t.repeating_id ? `${CHECKLISTS}/Repeating` : `${CHECKLISTS}/Unplanned`;
};

const detailStatus = (t: { completed_at: Date | null }): Status => (t.completed_at ? 'DELAYED' : 'PENDING');

export const shapeChecklistDetail = (t: ChecklistReportRow, employeeId: string) => ({
    id: t.id,
    name: t.name,
    serial_number: null,
    source: checklistSource(t, employeeId),
    planned_at: t.planned_at,
    status: detailStatus(t),
});

export const shapeChainlistDetail = (t: ChainlistReportRow) => ({
    id: t.id,
    name: t.step.name,
    serial_number: t.row.serial_number,
    source: `${CHAINLISTS}/${t.blueprint.name}/${t.project.name}`,
    planned_at: t.planned_at!,
    status: detailStatus(t),
});
