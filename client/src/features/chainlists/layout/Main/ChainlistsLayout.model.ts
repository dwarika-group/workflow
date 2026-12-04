import TimelineTwoToneIcon from '@mui/icons-material/TimelineTwoTone';
import WorkspacesTwoToneIcon from '@mui/icons-material/WorkspacesTwoTone';
import type { SocketChainlistProject } from 'services/socketClient';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import { collectDescendantIds } from 'features/chainlists/workspace/series/WorkspaceView.model';

export const DEFAULT_TIMELINE_TABS = 1;
export const MAX_TIMELINE_TABS = Number(import.meta.env.VITE_MAX_TIMELINE_TABS);

export const WORKSPACE_TAB_ID = 'WORKSPACE';

export const timelineTabId = (position: number): string => (position === 0 ? 'TIMELINE' : `TIMELINE_${position}`);

export const timelinePositionFromTabId = (id: string): number =>
    id === 'TIMELINE' ? 0 : Number(id.slice('TIMELINE_'.length));

export function closeTimelineTab(slotOrder: number[], position: number): { slotOrder: number[]; position: number } {
    const remaining = slotOrder.filter((_, i) => i !== position);
    if (remaining.length === 0) return { slotOrder: [0], position: 0 };
    return { slotOrder: remaining, position: Math.max(position - 1, 0) };
}

export function dropTimelineTab(
    slotOrder: number[],
    dropped: number,
    current: number,
): { slotOrder: number[]; position: number } {
    if (dropped < 0 || dropped >= slotOrder.length || slotOrder.length <= 1) return { slotOrder, position: current };
    if (dropped === current) return closeTimelineTab(slotOrder, dropped);
    return {
        slotOrder: slotOrder.filter((_, i) => i !== dropped),
        position: current > dropped ? current - 1 : current,
    };
}

export const canSeeProject = (
    project: Pick<SocketChainlistProject, 'blueprint' | 'doer_mode' | 'doer_list'>,
    blueprints: ChainlistBlueprintData[],
    employeeId: string | null,
    canWrite: boolean,
): boolean => {
    if (canWrite) return true;
    if (!employeeId) return false;
    if (project.doer_mode === 'WHITELIST') return project.doer_list.includes(employeeId);
    if (project.doer_mode === 'BLACKLIST' && project.doer_list.includes(employeeId)) return false;
    const familyIds = collectDescendantIds(blueprints, project.blueprint.id);
    return blueprints.some((b) => familyIds.has(b.id) && b.steps.some((s) => (s.doer_ids ?? []).includes(employeeId)));
};

export const ALL_TAB_IDS = [
    { id: WORKSPACE_TAB_ID },
    ...Array.from({ length: MAX_TIMELINE_TABS }, (_, position) => ({ id: timelineTabId(position) })),
];

export const WORKSPACE_TAB = {
    id: WORKSPACE_TAB_ID,
    label: 'Workspace',
    icon: WorkspacesTwoToneIcon,
    noun: 'workspace',
    hint: 'Search workspaces…',
};

export const TIMELINE_TAB = {
    id: timelineTabId(0),
    label: 'Timeline',
    icon: TimelineTwoToneIcon,
    noun: 'timeline',
    hint: 'Search timeline…',
};

export function buildTabs(timelineTabCount: number, isDesktop: boolean) {
    const timelineTabs = Array.from({ length: MAX_TIMELINE_TABS }, (_, position) => ({
        ...TIMELINE_TAB,
        id: timelineTabId(position),
        label: timelineTabCount <= 1 ? TIMELINE_TAB.label : `Timeline ${position + 1}`,
        hint: timelineTabCount <= 1 ? TIMELINE_TAB.hint : `Search timeline ${position + 1}…`,
        hidden: position >= timelineTabCount || !isDesktop,
    }));

    return [WORKSPACE_TAB, ...timelineTabs];
}
