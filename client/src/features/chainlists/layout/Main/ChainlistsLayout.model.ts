import DescriptionIcon from '@mui/icons-material/DescriptionTwoTone';
import TimelineTwoToneIcon from '@mui/icons-material/TimelineTwoTone';
import WorkspacesTwoToneIcon from '@mui/icons-material/WorkspacesTwoTone';
import type { SocketChainlistProject } from 'services/socketClient';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import { collectDescendantIds } from 'features/chainlists/workspace/series/WorkspaceView.model';

export const MAX_TIMELINE_TABS = Number(import.meta.env.VITE_MAX_TIMELINE_TABS);

export const WORKSPACE_TAB_ID = 'WORKSPACE';
export const FORMS_TAB_ID = 'FORMS';
export const isTimelineTabId = (id: string) => id !== WORKSPACE_TAB_ID && id !== FORMS_TAB_ID;

export const timelineTabId = (position: number): string => (position === 0 ? 'TIMELINE' : `TIMELINE_${position}`);

export const timelinePositionFromTabId = (id: string): number =>
    id === 'TIMELINE' ? 0 : Number(id.slice('TIMELINE_'.length));

export function removeTimelineSlots(
    slotOrder: number[],
    droppedSlots: ReadonlySet<number>,
    current: number,
): { slotOrder: number[]; position: number } {
    const remaining = slotOrder.filter((slot) => !droppedSlots.has(slot));
    if (current < 0 || remaining.length === 0) return { slotOrder: remaining, position: -1 };
    const activeSlot = slotOrder[current];
    const activePosition = activeSlot === undefined ? -1 : remaining.indexOf(activeSlot);
    if (activePosition !== -1) return { slotOrder: remaining, position: activePosition };
    const previousCount = slotOrder.slice(0, current).filter((slot) => !droppedSlots.has(slot)).length;
    return { slotOrder: remaining, position: Math.max(previousCount - 1, 0) };
}

export function timelineSlotsWithPicker(
    slotOrder: number[],
    selectedSlots: ReadonlySet<number>,
    maxTabs: number,
    activeSlot?: number,
): number[] {
    const selected = slotOrder.filter((slot) => selectedSlots.has(slot));
    if (selected.length >= maxTabs) return selected;
    const empty = slotOrder.filter((slot) => !selectedSlots.has(slot));
    const picker = activeSlot !== undefined && empty.includes(activeSlot) ? activeSlot : empty[0];
    const freeSlot =
        picker ?? Array.from({ length: maxTabs }, (_, index) => index).find((slot) => !selectedSlots.has(slot));
    return freeSlot === undefined ? selected : [...selected, freeSlot];
}

export function closeTimelineTab(slotOrder: number[], position: number): { slotOrder: number[]; position: number } {
    const slot = slotOrder[position];
    if (slot === undefined) return { slotOrder, position };
    return removeTimelineSlots(slotOrder, new Set([slot]), position);
}

export function dropTimelineTab(
    slotOrder: number[],
    dropped: number,
    current: number,
): { slotOrder: number[]; position: number } {
    const slot = slotOrder[dropped];
    if (slot === undefined) return { slotOrder, position: current };
    return removeTimelineSlots(slotOrder, new Set([slot]), current);
}

export const projectExcludesEmployee = (
    project: { doer_mode?: SocketChainlistProject['doer_mode']; doer_list?: string[] },
    employeeId: string | null,
) =>
    (project.doer_mode === 'WHITELIST' && (!employeeId || !project.doer_list?.includes(employeeId))) ||
    (project.doer_mode === 'BLACKLIST' && !!employeeId && !!project.doer_list?.includes(employeeId));

export const canSeeProject = (
    project: {
        blueprint: SocketChainlistProject['blueprint'];
        doer_mode?: SocketChainlistProject['doer_mode'];
        doer_list?: string[];
    },
    blueprints: ChainlistBlueprintData[],
    employeeId: string | null,
    canWrite: boolean,
): boolean => {
    if (projectExcludesEmployee(project, employeeId) || !employeeId) return false;
    if (canWrite || project.doer_mode === 'WHITELIST') return true;
    const familyIds = collectDescendantIds(blueprints, project.blueprint.id);
    return blueprints.some((b) => familyIds.has(b.id) && b.steps.some((s) => (s.doer_ids ?? []).includes(employeeId)));
};

export const ALL_TAB_IDS = [
    { id: WORKSPACE_TAB_ID },
    { id: FORMS_TAB_ID },
    ...Array.from({ length: MAX_TIMELINE_TABS }, (_, position) => ({ id: timelineTabId(position) })),
];

export const WORKSPACE_TAB = {
    id: WORKSPACE_TAB_ID,
    label: 'Workspace',
    icon: WorkspacesTwoToneIcon,
    noun: 'workspace',
    hint: 'Search workspaces…',
};

export const FORMS_TAB = {
    id: FORMS_TAB_ID,
    label: 'Forms',
    icon: DescriptionIcon,
    noun: 'form',
    hint: 'Search forms…',
};

export const TIMELINE_TAB = {
    id: timelineTabId(0),
    label: 'Timeline',
    icon: TimelineTwoToneIcon,
    noun: 'timeline',
    hint: 'Search timeline…',
};

export function buildTabs(timelineTabCount: number, isDesktop: boolean, isPhone: boolean) {
    const timelineTabs = Array.from({ length: MAX_TIMELINE_TABS }, (_, position) => ({
        ...TIMELINE_TAB,
        id: timelineTabId(position),
        label: timelineTabCount <= 1 ? TIMELINE_TAB.label : `Timeline ${position + 1}`,
        hint: timelineTabCount <= 1 ? TIMELINE_TAB.hint : `Search timeline ${position + 1}…`,
        hidden: position >= timelineTabCount || !isDesktop,
    }));

    if (isPhone) return [WORKSPACE_TAB, FORMS_TAB, { ...TIMELINE_TAB, disabled: true }];
    return [WORKSPACE_TAB, ...timelineTabs];
}
