import crypto from 'crypto';
import { isValidFormPassword } from './formPassword';
import { PipelineBlueprintStepSettingType, PipelineProjectSettingType, PipelineSettingStatus } from '@prisma/client';
import type { Prisma } from '@prisma/client';

export {
    PipelineBlueprintStepSettingType as STEP_SETTING_TYPE,
    PipelineProjectSettingType as PROJECT_SETTING_TYPE,
    PipelineSettingStatus as SETTING_STATUS,
} from '@prisma/client';
export type {
    PipelineBlueprintStepSettingType,
    PipelineProjectSettingType,
    PipelineSettingStatus,
} from '@prisma/client';

export interface SettingRow {
    name: string;
    status_bool: boolean;
    status_enum?: string | null;
    step_jump_id?: string | null;
}

export const SETTING_ROWS_SELECT = {
    select: { name: true, status_bool: true, status_enum: true, step_jump_id: true },
} as const;

export interface ProjectSettingRow {
    name: string;
    status: boolean;
    password?: string | null;
    serial_number_limit?: number | null;
    date_limit?: Date | null;
}

export const PROJECT_SETTING_ROWS_SELECT = {
    select: { name: true, status: true, password: true, serial_number_limit: true, date_limit: true },
} as const;

type StepValueName = 'FILE_UPLOAD' | 'YES_ACTION' | 'NO_ACTION' | 'SKIP_ACTION';
type StepFlagName = Exclude<PipelineBlueprintStepSettingType, StepValueName>;

export const STEP_FLAG_KEYS = {
    ASYNC_MODE: 'setting_async_mode',
    INHERIT_TIME: 'setting_inherit_time',
    EXAMINE_TIMETABLE: 'setting_examine_timetable',
    NOTIFY_DOERS: 'setting_notify_doers',
    CHOOSE_DOER: 'setting_choose_doer',
    REMARKS: 'setting_remarks',
    RECORD_LOCATION: 'setting_record_location',
    ADDITIONAL_DURATION: 'setting_additional_duration',
    UTILITY_MODE: 'setting_utility_mode',
    INDEPENDENT_FORM: 'setting_independent_form',
    FORWARD_UPLOADS: 'setting_forward_uploads',
    COMPUTED_COLUMNS: 'setting_computed_columns',
    FORM_SUBMIT: 'setting_form_submit',
} as const satisfies Record<StepFlagName, string>;

export const STEP_FLAG_NAMES = Object.keys(STEP_FLAG_KEYS) as StepFlagName[];

export type StepFlags = { [N in keyof typeof STEP_FLAG_KEYS as (typeof STEP_FLAG_KEYS)[N]]: boolean };

export type StepFileUpload = Extract<
    PipelineSettingStatus,
    'DISABLED' | 'OPTIONAL' | 'BLOCK_YES' | 'BLOCK_NO' | 'BLOCK_BOTH'
>;
export type StepAction = Extract<
    PipelineSettingStatus,
    'CONTINUE_NEXT' | 'CONTINUE_JUMP' | 'PREVIOUS_PURGE' | 'RESTART_PURGE' | 'RESTART_DUPLICATE' | 'STOP'
>;

export interface StepValues {
    setting_file_upload: StepFileUpload;
    setting_yes_action: StepAction;
    setting_yes_jump_step_id: string | null;
    setting_no_action: StepAction;
    setting_no_jump_step_id: string | null;
    setting_skip_action: StepAction;
    setting_skip_jump_step_id: string | null;
}

export type StepSettings = StepFlags & StepValues;

type ProjectFlagName = Exclude<PipelineProjectSettingType, 'PASSWORD_PROTECT_FORM'>;

export const PROJECT_SETTING_KEYS = {
    INTERNAL_FORM_ENABLED: 'setting_internal_form_enabled',
    EXTERNAL_FORM_ENABLED: 'setting_external_form_enabled',
} as const satisfies Record<ProjectFlagName, string>;

export const PROJECT_SETTING_NAMES = Object.keys(PROJECT_SETTING_KEYS) as ProjectFlagName[];

export type ProjectFlags = { [N in keyof typeof PROJECT_SETTING_KEYS as (typeof PROJECT_SETTING_KEYS)[N]]: boolean };

export type ProjectFormSettings = ProjectFlags & {
    setting_password_protect_form: string | null;
    serial_number_limit?: number | null;
    date_limit?: string | null;
};

const findRow = (rows: readonly SettingRow[], name: string): SettingRow | undefined =>
    rows.find((row) => row.name === name);

const isOn = (rows: readonly SettingRow[], name: string): boolean => findRow(rows, name)?.status_bool ?? false;

export const readStepSettings = (rows: readonly SettingRow[]): StepSettings => {
    const flags = Object.fromEntries(
        STEP_FLAG_NAMES.map((name) => [STEP_FLAG_KEYS[name], isOn(rows, name)]),
    ) as StepFlags;
    const fileUpload = findRow(rows, PipelineBlueprintStepSettingType.FILE_UPLOAD);
    const yes = findRow(rows, PipelineBlueprintStepSettingType.YES_ACTION);
    const no = findRow(rows, PipelineBlueprintStepSettingType.NO_ACTION);
    const skip = findRow(rows, PipelineBlueprintStepSettingType.SKIP_ACTION);
    return {
        ...flags,
        setting_file_upload: (fileUpload?.status_enum ?? PipelineSettingStatus.DISABLED) as StepFileUpload,
        setting_yes_action: (yes?.status_enum ?? PipelineSettingStatus.CONTINUE_NEXT) as StepAction,
        setting_yes_jump_step_id: yes?.step_jump_id ?? null,
        setting_no_action: (no?.status_enum ?? PipelineSettingStatus.STOP) as StepAction,
        setting_no_jump_step_id: no?.step_jump_id ?? null,
        setting_skip_action: (skip?.status_enum ?? PipelineSettingStatus.CONTINUE_NEXT) as StepAction,
        setting_skip_jump_step_id: skip?.step_jump_id ?? null,
    };
};

export const readProjectFlags = (rows: readonly ProjectSettingRow[]): ProjectFlags =>
    Object.fromEntries(
        PROJECT_SETTING_NAMES.map((name) => [
            PROJECT_SETTING_KEYS[name],
            rows.find((row) => row.name === name)?.status ?? false,
        ]),
    ) as ProjectFlags;

export type WithStepSettings<T extends { settings: readonly SettingRow[] }> = Omit<T, 'settings'> & StepSettings;

export const withStepSettings = <T extends { settings: readonly SettingRow[] }>({
    settings,
    ...rest
}: T): WithStepSettings<T> => ({ ...rest, ...readStepSettings(settings) }) as WithStepSettings<T>;

export type WithTaskStepSettings<T extends { step: { settings: readonly SettingRow[] } }> = Omit<T, 'step'> & {
    step: WithStepSettings<T['step']>;
};

export const withTaskStepSettings = <T extends { step: { settings: readonly SettingRow[] } }>(
    row: T,
): WithTaskStepSettings<T> => ({ ...row, step: withStepSettings(row.step) });

export type WithBlueprintStepSettings<T extends { steps: { settings: readonly SettingRow[] }[] }> = Omit<T, 'steps'> & {
    steps: WithStepSettings<T['steps'][number]>[];
};

export const withBlueprintStepSettings = <T extends { steps: { settings: readonly SettingRow[] }[] }>(
    blueprint: T,
): WithBlueprintStepSettings<T> => ({
    ...blueprint,
    steps: blueprint.steps.map((step) => withStepSettings(step)),
});

export const INDEPENDENT_FORM_ROWS_SELECT = {
    where: { name: PipelineBlueprintStepSettingType.INDEPENDENT_FORM },
    ...SETTING_ROWS_SELECT,
} as const;

export const isIndependentFormStep = (step: { settings: readonly SettingRow[] }): boolean =>
    isOn(step.settings, PipelineBlueprintStepSettingType.INDEPENDENT_FORM);

export const stepFlagIs = (name: StepFlagName, on: boolean): Prisma.PipelineBlueprintStepWhereInput =>
    on ? { settings: { some: { name, status_bool: true } } } : { settings: { none: { name, status_bool: true } } };

export const stepJumpsTo = (
    name: Extract<PipelineBlueprintStepSettingType, 'YES_ACTION' | 'NO_ACTION' | 'SKIP_ACTION'>,
    targetStepId: string,
): Prisma.PipelineBlueprintStepWhereInput => ({
    settings: { some: { name, status_enum: PipelineSettingStatus.CONTINUE_JUMP, step_jump_id: targetStepId } },
});

export const stepFileUploadIs = (value: StepFileUpload, on: boolean): Prisma.PipelineBlueprintStepWhereInput =>
    on
        ? { settings: { some: { name: PipelineBlueprintStepSettingType.FILE_UPLOAD, status_enum: value } } }
        : { settings: { none: { name: PipelineBlueprintStepSettingType.FILE_UPLOAD, status_enum: value } } };

export const stepSettingCreates = (
    input: Partial<StepSettings>,
): Prisma.PipelineBlueprintStepSettingUncheckedCreateWithoutStepInput[] => [
    ...STEP_FLAG_NAMES.map((name) => ({ name, status_bool: input[STEP_FLAG_KEYS[name]] ?? false })),
    {
        name: PipelineBlueprintStepSettingType.FILE_UPLOAD,
        status_enum: input.setting_file_upload ?? PipelineSettingStatus.DISABLED,
    },
    {
        name: PipelineBlueprintStepSettingType.YES_ACTION,
        status_enum: input.setting_yes_action ?? PipelineSettingStatus.CONTINUE_NEXT,
        step_jump_id: input.setting_yes_jump_step_id ?? null,
    },
    {
        name: PipelineBlueprintStepSettingType.NO_ACTION,
        status_enum: input.setting_no_action ?? PipelineSettingStatus.STOP,
        step_jump_id: input.setting_no_jump_step_id ?? null,
    },
    {
        name: PipelineBlueprintStepSettingType.SKIP_ACTION,
        status_enum: input.setting_skip_action ?? PipelineSettingStatus.CONTINUE_NEXT,
        step_jump_id: input.setting_skip_jump_step_id ?? null,
    },
];

const valueUpsert = (
    stepId: string,
    name: StepValueName,
    fallback: PipelineSettingStatus,
    status: PipelineSettingStatus | undefined,
    stepJumpId: string | null | undefined,
): Prisma.PipelineBlueprintStepSettingUpsertWithWhereUniqueWithoutStepInput[] =>
    status === undefined && stepJumpId === undefined
        ? []
        : [
              {
                  where: { step_id_name: { step_id: stepId, name } },
                  create: { name, status_enum: status ?? fallback, step_jump_id: stepJumpId ?? null },
                  update: {
                      ...(status !== undefined ? { status_enum: status } : {}),
                      ...(stepJumpId !== undefined ? { step_jump_id: stepJumpId } : {}),
                  },
              },
          ];

export const stepSettingUpserts = (
    stepId: string,
    input: Partial<StepSettings>,
): Prisma.PipelineBlueprintStepSettingUpsertWithWhereUniqueWithoutStepInput[] => [
    ...STEP_FLAG_NAMES.filter((name) => input[STEP_FLAG_KEYS[name]] !== undefined).map((name) => {
        const status_bool = input[STEP_FLAG_KEYS[name]]!;
        return {
            where: { step_id_name: { step_id: stepId, name } },
            create: { name, status_bool },
            update: { status_bool },
        };
    }),
    ...valueUpsert(
        stepId,
        PipelineBlueprintStepSettingType.FILE_UPLOAD,
        PipelineSettingStatus.DISABLED,
        input.setting_file_upload,
        undefined,
    ),
    ...valueUpsert(
        stepId,
        PipelineBlueprintStepSettingType.YES_ACTION,
        PipelineSettingStatus.CONTINUE_NEXT,
        input.setting_yes_action,
        input.setting_yes_jump_step_id,
    ),
    ...valueUpsert(
        stepId,
        PipelineBlueprintStepSettingType.NO_ACTION,
        PipelineSettingStatus.STOP,
        input.setting_no_action,
        input.setting_no_jump_step_id,
    ),
    ...valueUpsert(
        stepId,
        PipelineBlueprintStepSettingType.SKIP_ACTION,
        PipelineSettingStatus.CONTINUE_NEXT,
        input.setting_skip_action,
        input.setting_skip_jump_step_id,
    ),
];

export const clearFirstPositionSettings = {
    settings: {
        updateMany: [
            {
                where: {
                    name: {
                        in: [
                            PipelineBlueprintStepSettingType.INHERIT_TIME,
                            PipelineBlueprintStepSettingType.CHOOSE_DOER,
                        ],
                    },
                },
                data: { status_bool: false },
            },
            {
                where: {
                    name: PipelineBlueprintStepSettingType.YES_ACTION,
                    status_enum: PipelineSettingStatus.PREVIOUS_PURGE,
                },
                data: { status_enum: PipelineSettingStatus.CONTINUE_NEXT },
            },
            {
                where: {
                    name: PipelineBlueprintStepSettingType.NO_ACTION,
                    status_enum: PipelineSettingStatus.PREVIOUS_PURGE,
                },
                data: { status_enum: PipelineSettingStatus.STOP },
            },
            {
                where: { name: PipelineBlueprintStepSettingType.SKIP_ACTION },
                data: { status_enum: PipelineSettingStatus.CONTINUE_NEXT, step_jump_id: null },
            },
        ],
    },
} satisfies Prisma.PipelineBlueprintStepUpdateInput;

export const readProjectFormSettings = (rows: readonly ProjectSettingRow[]): ProjectFormSettings => {
    const settings = rows.find((row) => row.name === PipelineProjectSettingType.INTERNAL_FORM_ENABLED);
    return {
        ...readProjectFlags(rows),
        ...(settings?.serial_number_limit != null && { serial_number_limit: settings.serial_number_limit }),
        ...(settings?.date_limit && {
            date_limit: settings.date_limit.toISOString().slice(0, 10),
        }),
        setting_password_protect_form:
            rows.find((row) => row.name === PipelineProjectSettingType.PASSWORD_PROTECT_FORM)?.password ?? null,
    };
};

const passwordDigest = (value: string): Buffer => crypto.createHash('sha256').update(value).digest();

export const isFormPasswordAccepted = (expected: string | null, given: string | null): boolean =>
    expected === null ||
    (given !== null &&
        isValidFormPassword(given) &&
        crypto.timingSafeEqual(passwordDigest(expected), passwordDigest(given)));

export const publicFormSettings = ({ setting_password_protect_form: password, ...settings }: ProjectFormSettings) => ({
    ...settings,
    password_required: password !== null,
});

export const shapeFormSettings = (
    rows: readonly (ProjectSettingRow & { blueprint_id: string })[],
): Record<string, ReturnType<typeof publicFormSettings>> => {
    const byBlueprint = new Map<string, ProjectSettingRow[]>();
    for (const row of rows) byBlueprint.set(row.blueprint_id, [...(byBlueprint.get(row.blueprint_id) ?? []), row]);
    return Object.fromEntries(
        [...byBlueprint].map(([blueprintId, list]) => [blueprintId, publicFormSettings(readProjectFormSettings(list))]),
    );
};

export const projectSettingRows = (flags: ProjectFlags): { name: PipelineProjectSettingType; status: boolean }[] =>
    PROJECT_SETTING_NAMES.map((name) => ({ name, status: flags[PROJECT_SETTING_KEYS[name]] }));
