import AssignmentIcon from '@mui/icons-material/DescriptionTwoTone';
import SettingsIcon from '@mui/icons-material/SettingsTwoTone';
import AddIcon from '@mui/icons-material/AddTwoTone';
import CloseIcon from '@mui/icons-material/CloseTwoTone';
import type { OptionMenuItem } from 'components';
import { DRAWER_WIDTH } from 'layouts/MainDrawerLayout/MainDrawerLayout.model';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { RowFormField } from 'features/chainlists/shared/series/Task.types';
import type { ChainlistFormSetting } from 'features/chainlists/shared/series/ProjectItem.types';
import type { OfficeCalendarInput } from 'utils/officeCalendar';
import {
    getZonedMinutesSinceMidnight,
    isOfficeClosed,
    isOnLeave,
    nextAvailableForAll,
    zonedDateAtMinutes,
} from 'utils/officeCalendar';
import { withoutRemovedAttachments, withoutRemovedFormFiles } from 'features/chainlists/shared/utility/removedFiles';
import type { TaskPoint, TaskRow } from './TimelineView.types';

export const FORM_SUBMIT_ITEM: OptionMenuItem = { id: 'form-submit', label: 'Form submit', icon: AssignmentIcon };
export const FORM_SETTINGS_ITEM: OptionMenuItem = { id: 'form-settings', label: 'Form settings', icon: SettingsIcon };
export const CHANGE_PROJECT_ITEM: OptionMenuItem = {
    id: 'select-project',
    label: 'Select project',
    icon: AddIcon,
};
export const CLOSE_PROJECT_ITEM: OptionMenuItem = {
    id: 'close-project',
    label: 'Close project',
    icon: CloseIcon,
    color: 'error' as const,
};

export const SCROLL_THRESHOLD = 4;
export const EXPAND_CONFIRM_DELAY = 250;

export const canSafelyExpand = (el: HTMLElement): boolean => {
    if (el.scrollLeft > SCROLL_THRESHOLD) return false;
    if (el.scrollWidth > el.clientWidth + SCROLL_THRESHOLD) return true;
    return el.scrollWidth <= el.clientWidth - DRAWER_WIDTH / 2 + SCROLL_THRESHOLD;
};

export const DEFAULT_FORM_SETTING: ChainlistFormSetting = {
    setting_internal_form_enabled: false,
    setting_external_form_enabled: false,
    setting_password_protect_form: null,
};

export const getFormSettingsDialogValue = (
    dialogBlueprintId: string | null,
    restoreValues: Record<string, ChainlistFormSetting>,
    formSettings: Record<string, ChainlistFormSetting> | undefined,
): ChainlistFormSetting => {
    if (!dialogBlueprintId) return DEFAULT_FORM_SETTING;
    return restoreValues[dialogBlueprintId] ?? formSettings?.[dialogBlueprintId] ?? DEFAULT_FORM_SETTING;
};

export const getFormSettingForceEnable = (
    dialogBlueprintId: string | null,
    restoreValues: Record<string, ChainlistFormSetting>,
): boolean => (dialogBlueprintId ? dialogBlueprintId in restoreValues : false);

export const isSameFormSetting = (a: ChainlistFormSetting, b: ChainlistFormSetting): boolean =>
    a.setting_internal_form_enabled === b.setting_internal_form_enabled &&
    a.setting_external_form_enabled === b.setting_external_form_enabled &&
    (a.setting_password_protect_form ?? null) === (b.setting_password_protect_form ?? null);

export const isFormSettingPending = (blueprintId: string | null, pendingBlueprintIds: Set<string>): boolean =>
    !!blueprintId && pendingBlueprintIds.has(blueprintId);

export const getFormMenuItems = ({
    canUseFormMenu,
    canWrite,
    isFamilyDoer,
    writeLocked,
    internalFormEnabled,
    formSettingPending,
    formSubmitPending,
}: {
    canUseFormMenu: boolean;
    canWrite: boolean;
    isFamilyDoer: boolean;
    writeLocked: boolean;
    internalFormEnabled: boolean;
    formSettingPending: boolean;
    formSubmitPending?: boolean;
}): OptionMenuItem[] => [
    CHANGE_PROJECT_ITEM,
    ...(canUseFormMenu && (canWrite || isFamilyDoer)
        ? [
              {
                  ...FORM_SUBMIT_ITEM,
                  disabled: formSubmitPending || !internalFormEnabled || (writeLocked && !isFamilyDoer),
              },
              { ...FORM_SETTINGS_ITEM, disabled: formSettingPending },
          ]
        : []),
    CLOSE_PROJECT_ITEM,
];

const extractDurationValue = (formData: RowFormField[]): number => {
    const entry = formData.find((f) => f.type === 'duration');
    const raw = entry ? (Array.isArray(entry.data) ? entry.data[0] : entry.data) : undefined;
    const value = Number(raw);
    return Number.isFinite(value) ? value : 0;
};

export const effectiveStepDuration = (
    step: Pick<ChainlistStep, 'duration' | 'setting_additional_duration'>,
    formData: RowFormField[],
): number => (step.setting_additional_duration ? step.duration + extractDurationValue(formData) : step.duration);

const parseMinutesSinceMidnight = (time: string): number => {
    const [hour, minute] = time.split(':').map(Number) as [number, number];
    return hour * 60 + minute;
};

export const findTimingReferencePoint = (
    points: TaskPoint[],
    steps: Pick<ChainlistStep, 'id' | 'position' | 'setting_utility_mode'>[],
    targetPosition: number,
): TaskPoint | undefined => {
    const positionByStepId = new Map(steps.filter((s) => !s.setting_utility_mode).map((s) => [s.id, s.position]));
    let best: TaskPoint | undefined;
    let bestPosition = -Infinity;
    for (const p of points) {
        if (p.planned_at === null) continue;
        const position = positionByStepId.get(p.step_id);
        if (position === undefined || position >= targetPosition) continue;
        if (position > bestPosition) {
            best = p;
            bestPosition = position;
        }
    }
    return best;
};

export interface ChosenDoerScheduleInput {
    step: Pick<
        ChainlistStep,
        | 'position'
        | 'duration'
        | 'setting_additional_duration'
        | 'setting_inherit_time'
        | 'setting_examine_timetable'
        | 'doer_ids'
    >;
    steps: Pick<ChainlistStep, 'id' | 'position' | 'setting_utility_mode'>[];
    points: TaskPoint[];
    formData: RowFormField[];
    calendar: OfficeCalendarInput;
    getStartTime: (employeeId: string) => string | null | undefined;
}

export const estimateChosenDoerPlannedAt = ({
    step,
    steps,
    points,
    formData,
    calendar,
    getStartTime,
}: ChosenDoerScheduleInput): string => {
    const now = new Date().toISOString();
    const reference = findTimingReferencePoint(points, steps, step.position);
    const previousResolvedAt = reference?.resolved_at ?? reference?.planned_at ?? now;
    const previousPlannedAt = reference?.planned_at ?? previousResolvedAt;

    const duration = effectiveStepDuration(step, formData);
    const base = step.setting_inherit_time ? previousPlannedAt : previousResolvedAt;
    const naive = new Date(new Date(base).getTime() + duration * 60000);

    if (!step.setting_examine_timetable || step.doer_ids.length === 0) return naive.toISOString();

    const isBlocked = isOfficeClosed(calendar, naive) || step.doer_ids.every((id) => isOnLeave(calendar, id, naive));
    if (!isBlocked) return naive.toISOString();

    const availableFrom = nextAvailableForAll(calendar, naive, step.doer_ids);
    if (!availableFrom) return naive.toISOString();

    if (step.setting_inherit_time) {
        return zonedDateAtMinutes(availableFrom, getZonedMinutesSinceMidnight(naive)).toISOString();
    }

    const startMinutes = step.doer_ids
        .map((id) => getStartTime(id))
        .filter((t): t is string => !!t)
        .map(parseMinutesSinceMidnight);
    if (startMinutes.length === 0) return availableFrom.toISOString();

    const avgMinutes = Math.round(startMinutes.reduce((a, b) => a + b, 0) / startMinutes.length);
    return zonedDateAtMinutes(availableFrom, avgMinutes).toISOString();
};

export const withoutRemovedRows = <Bucket extends { rows: TaskRow[] }>(
    bucketsByProject: Record<string, Record<string, Bucket>>,
    removed: ReadonlyMap<string, unknown>,
): Record<string, Record<string, Bucket>> => {
    if (removed.size === 0) return bucketsByProject;
    let anyProjectChanged = false;
    const nextProjects = Object.entries(bucketsByProject).map(([projectId, buckets]) => {
        let projectChanged = false;
        const nextBuckets = Object.entries(buckets).map(([blueprintId, bucket]) => {
            const rows = bucket.rows.filter((row) => !removed.has(row.id));
            if (rows.length === bucket.rows.length) return [blueprintId, bucket] as const;
            projectChanged = true;
            return [blueprintId, { ...bucket, rows }] as const;
        });
        if (!projectChanged) return [projectId, buckets] as const;
        anyProjectChanged = true;
        return [projectId, Object.fromEntries(nextBuckets)] as const;
    });
    return anyProjectChanged ? Object.fromEntries(nextProjects) : bucketsByProject;
};

export const withoutRemovedRowFiles = (rows: TaskRow[], removed: ReadonlySet<string>): TaskRow[] => {
    if (removed.size === 0) return rows;
    let changed = false;
    const next = rows.map((row) => {
        let pointsChanged = false;
        const points = row.points.map((point) => {
            const attachments = withoutRemovedAttachments(point.attachments, removed);
            if (attachments === point.attachments) return point;
            pointsChanged = true;
            return { ...point, attachments };
        });
        const formData = withoutRemovedFormFiles(row.form_data, removed);
        if (!pointsChanged && formData === row.form_data) return row;
        changed = true;
        return { ...row, form_data: formData, points: pointsChanged ? points : row.points };
    });
    return changed ? next : rows;
};
