import type { ChecklistReportRow, ChainlistReportRow } from './details.model';

type Status = 'PENDING' | 'DELAYED';

const CHECKLISTS = 'Checklists';
const CHAINLISTS = 'Chainlists';

const checklistSource = (t: ChecklistReportRow): string => {
    if (t.repeating_id) return `${CHECKLISTS}/Repeating`;
    return t.assigner_id === t.doer_id ? `${CHECKLISTS}/Unplanned` : `${CHECKLISTS}/Delegated`;
};

const detailStatus = (t: { completed_at: Date | null }): Status => (t.completed_at ? 'DELAYED' : 'PENDING');

export const shapeChecklistDetail = (t: ChecklistReportRow) => ({
    id: t.id,
    name: t.name,
    source: checklistSource(t),
    planned_at: t.planned_at,
    status: detailStatus(t),
});

export const shapeChainlistDetail = (t: ChainlistReportRow) => ({
    id: t.id,
    name: t.step.name,
    source: `${CHAINLISTS}/${t.blueprint.name}/${t.project.name}`,
    planned_at: t.planned_at!,
    status: detailStatus(t),
});
