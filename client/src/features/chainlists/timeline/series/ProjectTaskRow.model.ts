import { alpha } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import { TIMEZONE } from 'utils/dayjs';
import { APP_SPACING } from 'config/theme';
import { SPACING_UNIT_PX } from 'layouts/grid.model';
import { formatDuration } from 'components/FormEngine/duration';
import { SELECTABLE_TEXT_SELECTOR, selectableTextSx } from 'hooks/useSelectableText';
import type { PointResolution, RowFormField } from 'features/chainlists/shared/series/Task.types';
import { formTextValue } from 'features/chainlists/shared/utility/formValue';
import type { TaskPoint, TaskRow } from './TimelineView.types';
import type {
    ChainlistStep,
    ChainlistStepAction,
    ChainlistFileUpload,
} from 'features/chainlists/shared/series/BlueprintItem.types';

export const TIMELINE_DATE_FORMAT = 'DD/MM HH:mm';

export const rowFilesPreviewKey = (rowId: string): string => `row-files:${rowId}`;
export const taskFilesPreviewKey = (taskId: string): string => `task-files:${taskId}`;

export const actionIconBoxSx = {
    width: 56,
    height: 56,
    flexShrink: 0,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '1px solid',
    borderColor: (theme: Theme) => alpha(theme.palette.text.primary, 0.23),
    borderRadius: 1,
} as const;

const OFFSET_SUFFIX = /(Z|[+-]\d{2}:?\d{2})$/;

const timelineDateFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});

export function formatTimelineDate(value: string | Date | null): string {
    if (value === null) return 'Unassigned';
    const instant = typeof value === 'string' ? toInstant(value) : value.getTime();
    if (!Number.isFinite(instant)) return 'Unassigned';
    const parts = timelineDateFormatter.formatToParts(instant);
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)!.value;
    return `${get('day')}/${get('month')} ${get('hour')}:${get('minute')}`;
}

const toInstant = (value: string): number => (OFFSET_SUFFIX.test(value) ? Date.parse(value) : Number.NaN);

export const isAfterInstant = (value: string, other: string): boolean => toInstant(value) > toInstant(other);

export const RESOLUTION_OPTIONS: { label: string; value: PointResolution }[] = [
    { label: 'Yes', value: 'COMPLETED' },
    { label: 'No', value: 'CANCELLED' },
];

export const getDisabledResolutions = (
    settingFileUpload: ChainlistFileUpload,
    hasAttachments: boolean,
): PointResolution[] => {
    if (hasAttachments) return [];
    const disabled: PointResolution[] = [];
    if (settingFileUpload === 'BLOCK_YES' || settingFileUpload === 'BLOCK_BOTH') disabled.push('COMPLETED');
    if (settingFileUpload === 'BLOCK_NO' || settingFileUpload === 'BLOCK_BOTH') disabled.push('CANCELLED');
    return disabled;
};

export const POINT_CARD_HEIGHT = 80;

export const CONNECTOR_WIDTH = APP_SPACING.sm * 8;

export const ROW_PITCH = POINT_CARD_HEIGHT + APP_SPACING.xs * SPACING_UNIT_PX;

export const START_CARD_ACTION_WIDTH = 20;
export const selectableTimelineCellSx = {
    [`& ${SELECTABLE_TEXT_SELECTOR}, & ${SELECTABLE_TEXT_SELECTOR} *`]: selectableTextSx,
} as const;

export const STATUS_FIELD_WIDTH = 112;
export const COMPACT_STATUS_FIELD_WIDTH = 76;
export const DOER_FIELD_WIDTH = STATUS_FIELD_WIDTH * 2;
const UPLOAD_EXTRA_WIDTH = 124;
const CARD_ROW_GAP = APP_SPACING.xs * 8;
const CARD_PADDING = APP_SPACING.xs * 8;
const DOER_ACTIONS_WIDTH = 2 * (actionIconBoxSx.width + CARD_ROW_GAP);
export const DOER_CHOICE_WIDTH = DOER_FIELD_WIDTH + DOER_ACTIONS_WIDTH;
export const TIMESTAMP_COLUMN_WIDTH = 100;
const ACTION_ICON_WIDTH = 56;

export interface StepTraits {
    async: boolean;
    inheritTime: boolean;
    notifyDoers: boolean;
    chooseDoer: boolean;
    fileUpload: boolean;
    remarks: boolean;
    recordLocation: boolean;
    yesAction: ChainlistStepAction;
    noAction: ChainlistStepAction;
    skipAction: ChainlistStepAction;
}

export const getStepTraits = (step: ChainlistStep): StepTraits => ({
    async: step.setting_async_mode,
    inheritTime: step.setting_inherit_time,
    notifyDoers: step.setting_notify_doers,
    chooseDoer: step.setting_choose_doer,
    fileUpload: step.setting_file_upload !== 'DISABLED',
    remarks: step.setting_remarks,
    recordLocation: step.setting_record_location,
    yesAction: step.setting_yes_action,
    noAction: step.setting_no_action,
    skipAction: step.setting_skip_action,
});

export const wasPreviousStepContinued = (
    previousStep: ChainlistStep | undefined,
    previousPoint: TaskPoint | undefined,
) => {
    if (!previousStep || !previousPoint) return false;
    const traits = getStepTraits(previousStep);
    if (previousPoint.planned_at === null) {
        const isSkipped =
            traits.chooseDoer && previousPoint.resolution === 'CANCELLED' && !previousPoint.chosen_doer_id;
        return isSkipped && (traits.async || traits.skipAction === 'CONTINUE_NEXT');
    }
    if (traits.async) return true;
    if (previousPoint.resolution === 'COMPLETED') return traits.yesAction === 'CONTINUE_NEXT';
    if (previousPoint.resolution === 'CANCELLED') return traits.noAction === 'CONTINUE_NEXT';
    return false;
};

export type StepCardVariant = 'pendingAssignment' | 'skipped' | 'future' | 'link' | 'normal';

export interface StepCardTraits {
    variant: StepCardVariant;
    isActive: boolean;
    canAct: boolean;
    canChooseDoer: boolean;
    canManageDoer: boolean;
}

const getJumpTargetStepId = (step: ChainlistStep, point: TaskPoint): string | null => {
    if (point.planned_at === null) {
        return point.resolution === 'CANCELLED' &&
            !step.setting_async_mode &&
            step.setting_skip_action === 'CONTINUE_JUMP'
            ? step.setting_skip_jump_step_id
            : null;
    }
    if (point.resolution === 'COMPLETED' && step.setting_yes_action === 'CONTINUE_JUMP') {
        return step.setting_yes_jump_step_id;
    }
    if (point.resolution === 'CANCELLED' && step.setting_no_action === 'CONTINUE_JUMP') {
        return step.setting_no_jump_step_id;
    }
    return null;
};

const getEffectiveJumpTargetPosition = (
    step: ChainlistStep,
    point: TaskPoint,
    stepById: Map<string, { position: number; point: TaskPoint; chooseDoer: boolean }>,
): number | null => {
    const targetStepId = getJumpTargetStepId(step, point);
    if (!targetStepId) return null;
    const target = stepById.get(targetStepId);
    if (!target || (target.point.planned_at === null && !target.chooseDoer)) return null;
    return target.position;
};

export const isCardWriteLocked = (
    step: Pick<ChainlistStep, 'id'>,
    point: Pick<TaskPoint, 'id'>,
    pendingIds: Set<string> | undefined,
    pendingDoerChoiceIds: Set<string> | undefined,
): boolean =>
    (pendingIds?.has(step.id) ?? false) ||
    (pendingIds?.has(point.id) ?? false) ||
    (pendingDoerChoiceIds?.has(point.id) ?? false);

export const getStepCardTraits = (
    orderedPoints: { step: ChainlistStep; point: TaskPoint }[],
    index: number,
    currentEmployeeId: string | null,
    isStepSwapPending: boolean,
    rowCreatedAt?: string,
): StepCardTraits => {
    const { step, point } = orderedPoints[index]!;
    let previousIndex = index - 1;
    while (previousIndex >= 0 && orderedPoints[previousIndex]!.step.setting_utility_mode) previousIndex -= 1;
    const previousStep = orderedPoints[previousIndex]?.step;
    const previousPoint = orderedPoints[previousIndex]?.point;
    const traits = getStepTraits(step);
    const isFuture = point.planned_at === null;
    const isActive = !isFuture && point.resolution === null;

    const canAct =
        !!currentEmployeeId &&
        (point.chosen_doer_id
            ? point.chosen_doer_id === currentEmployeeId
            : (step.doer_ids ?? []).includes(currentEmployeeId)) &&
        !isStepSwapPending;

    const earlierPoints = orderedPoints.slice(0, index);
    const lastExecuted = [...earlierPoints]
        .reverse()
        .find(
            ({ step: earlierStep, point: earlierPoint }) =>
                !earlierStep.setting_utility_mode && earlierPoint.planned_at !== null,
        );
    const isPreviousDoer =
        !!currentEmployeeId &&
        !!lastExecuted &&
        (lastExecuted.point.chosen_doer_id
            ? lastExecuted.point.chosen_doer_id === currentEmployeeId
            : (lastExecuted.step.doer_ids ?? []).includes(currentEmployeeId));

    const reachedByJump = earlierPoints.some(
        ({ step: earlierStep, point: earlierPoint }) => getJumpTargetStepId(earlierStep, earlierPoint) === step.id,
    );
    const previousReachedNext = reachedByJump || wasPreviousStepContinued(previousStep, previousPoint);
    const isSkipped =
        traits.chooseDoer && point.resolution === 'CANCELLED' && !point.chosen_doer_id && point.planned_at === null;

    const stepById = new Map(
        orderedPoints.map((o) => [
            o.step.id,
            { position: o.step.position, point: o.point, chooseDoer: o.step.setting_choose_doer },
        ]),
    );
    const isJumpSkipped =
        isFuture &&
        !isSkipped &&
        point.resolution === null &&
        earlierPoints.some(
            ({ step: earlierStep, point: earlierPoint }) =>
                (getEffectiveJumpTargetPosition(earlierStep, earlierPoint, stepById) ?? -Infinity) > step.position,
        );

    const lastReached = [...earlierPoints]
        .reverse()
        .find(({ point: earlierPoint }) => earlierPoint.planned_at !== null || earlierPoint.resolution !== null);
    const movedOnAt = lastReached ? lastReached.point.resolved_at : (rowCreatedAt ?? null);
    const isAddedLater =
        isFuture && point.resolution === null && !!movedOnAt && isAfterInstant(step.created_at, movedOnAt);

    const isPendingAssignment =
        traits.chooseDoer && isFuture && previousReachedNext && !isSkipped && !isJumpSkipped && !isAddedLater;

    const variant: StepCardVariant = isPendingAssignment
        ? 'pendingAssignment'
        : isSkipped || isJumpSkipped || isAddedLater
          ? 'skipped'
          : isFuture
            ? 'future'
            : step.type === 'LINK'
              ? 'link'
              : 'normal';

    const canManageDoer =
        traits.chooseDoer && point.resolution === null && (isActive || isPendingAssignment) && isPreviousDoer;
    return { variant, isActive, canAct, canChooseDoer: canManageDoer && !isStepSwapPending, canManageDoer };
};

export const getLinkedRowProgress = (steps: ChainlistStep[], row?: TaskRow): { done: number; total: number } => {
    if (!row) return { done: 0, total: steps.filter((step) => !step.setting_utility_mode).length };

    const pointsByStep = new Map(row.points.map((point) => [point.step_id, point]));
    const orderedPoints = steps.flatMap((step) => {
        const point = pointsByStep.get(step.id);
        return point ? [{ step, point }] : [];
    });
    let done = 0;
    let total = 0;
    orderedPoints.forEach(({ step, point }, index) => {
        if (step.setting_utility_mode) return;
        total++;
        if (
            point.resolution !== null ||
            (point.planned_at === null &&
                getStepCardTraits(orderedPoints, index, null, false, row.created_at).variant === 'skipped')
        ) {
            done++;
        }
    });
    return { done, total };
};

export const countActionablePoints = (
    rows: TaskRow[],
    steps: ChainlistStep[],
    currentEmployeeId: string | null,
): number => {
    if (!currentEmployeeId) return 0;
    let count = 0;
    for (const row of rows) {
        const orderedPoints = steps.flatMap((step) => {
            const point = row.points.find((p) => p.step_id === step.id);
            return point ? [{ step, point }] : [];
        });
        orderedPoints.forEach((_, index) => {
            const { isActive, canAct } = getStepCardTraits(orderedPoints, index, currentEmployeeId, false);
            if (isActive && canAct) count += 1;
        });
    }
    return count;
};

export interface RowTextField {
    type: RowFormField['type'];
    label: string;
    data: string | string[];
}

export const deriveTextFields = (fields: RowFormField[]): RowTextField[] =>
    fields
        .filter((f) => f.type !== 'photos' && f.type !== 'documents')
        .map((f) =>
            f.type === 'duration'
                ? { ...f, data: typeof f.data === 'string' && f.data ? formatDuration(Number(f.data)) : '' }
                : { ...f, data: formTextValue(f.data) },
        );

export const REMARKS_FIELD_WIDTH = 56;

export const REMARKS_PREVIEW_WIDTH = 262;

export const REMARKS_MAX_LENGTH = 300;

export const START_CARD_EXPAND_HEADER_THRESHOLD = 3;

export const START_CARD_FIELDS_MAX_WIDTH = REMARKS_PREVIEW_WIDTH * 2;

export const getStartCardFieldsWidth = (headerCount: number): number =>
    headerCount > START_CARD_EXPAND_HEADER_THRESHOLD ? START_CARD_FIELDS_MAX_WIDTH : REMARKS_PREVIEW_WIDTH;

const CARD_EDGE_GAP = CARD_ROW_GAP / 2;
const CARD_BORDER_WIDTH = 2;

export const LINK_CARD_WIDTH =
    CARD_BORDER_WIDTH + CARD_EDGE_GAP * 2 + START_CARD_ACTION_WIDTH + CARD_EDGE_GAP + REMARKS_PREVIEW_WIDTH;

export const getRowStartCardWidth = (fieldsWidth: number, canRemoveRows: boolean): number => {
    const actionCount = canRemoveRows ? 2 : 1;
    return (
        CARD_BORDER_WIDTH +
        CARD_EDGE_GAP * 2 +
        START_CARD_ACTION_WIDTH +
        fieldsWidth +
        ACTION_ICON_WIDTH * actionCount +
        CARD_ROW_GAP * (actionCount + 1)
    );
};

export const ROW_START_CARD_WIDTH = getRowStartCardWidth(START_CARD_FIELDS_MAX_WIDTH, true);

export const getRowsStartCardFieldsWidth = (rows: { form_data: RowFormField[] }[]): number => {
    const maxHeaderCount = rows.reduce((max, row) => Math.max(max, 1 + deriveTextFields(row.form_data).length), 1);
    return getStartCardFieldsWidth(maxHeaderCount);
};

export const getCardWidth = (step: {
    type: string;
    setting_file_upload: ChainlistFileUpload;
    setting_choose_doer: boolean;
    setting_remarks: boolean;
    setting_form_submit?: boolean;
    setting_record_location: boolean;
    setting_utility_mode?: boolean;
}) => {
    if (step.type === 'LINK') return LINK_CARD_WIDTH;

    const hasFormLinks = !!step.setting_form_submit;
    const extraFieldWidths = [
        ...(step.setting_file_upload !== 'DISABLED'
            ? [UPLOAD_EXTRA_WIDTH]
            : step.setting_record_location
              ? [REMARKS_FIELD_WIDTH]
              : []),
        ...(step.setting_choose_doer ? [DOER_CHOICE_WIDTH] : []),
        ...(step.setting_remarks
            ? [REMARKS_PREVIEW_WIDTH]
            : step.setting_utility_mode && (!hasFormLinks || step.setting_file_upload !== 'DISABLED')
              ? [TIMESTAMP_COLUMN_WIDTH]
              : []),
        ...(hasFormLinks ? [REMARKS_PREVIEW_WIDTH] : []),
    ];
    const extrasWidth = extraFieldWidths.reduce((sum, w) => sum + w, 0);
    if (step.setting_utility_mode) {
        return (
            CARD_BORDER_WIDTH + CARD_PADDING * 2 + extrasWidth + Math.max(0, extraFieldWidths.length - 1) * CARD_ROW_GAP
        );
    }
    const gaps = 1 + extraFieldWidths.length;
    return (
        CARD_BORDER_WIDTH +
        CARD_PADDING * 2 +
        TIMESTAMP_COLUMN_WIDTH +
        extrasWidth +
        STATUS_FIELD_WIDTH +
        gaps * CARD_ROW_GAP
    );
};
