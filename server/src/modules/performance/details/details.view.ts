import type { ChecklistDetailRow, ChainlistDetailRow } from './details.model';

type Status = 'PENDING' | 'DELAYED';

const CHECKLISTS = 'Checklists';
const CHAINLISTS = 'Chainlists';

const checklistSource = (t: ChecklistDetailRow): string => {
    if (t.repeating_id) return `${CHECKLISTS}/Repeating`;
    return t.assigner_id === t.doer_id ? `${CHECKLISTS}/Unplanned` : `${CHECKLISTS}/Delegated`;
};

export const shapeChecklistDetail = (t: ChecklistDetailRow, todayStart: Date) => ({
    id: t.id,
    name: t.name,
    source: checklistSource(t),
    planned_at: t.planned_at,
    status: (t.planned_at < todayStart ? 'DELAYED' : 'PENDING') as Status,
});

export const shapeChainlistDetail = (t: ChainlistDetailRow, now: Date) => ({
    id: t.id,
    name: t.step.name,
    source: `${CHAINLISTS}/${t.blueprint.name}/${t.project.name}`,
    planned_at: t.planned_at!,
    status: (t.planned_at! < now ? 'DELAYED' : 'PENDING') as Status,
});
