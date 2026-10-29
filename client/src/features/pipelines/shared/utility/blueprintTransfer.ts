import type { Employee } from 'providers/EmployeeProvider';
import type {
    PipelineBlueprintData,
    PipelineStep,
    PipelineStepAction,
    PipelineFileUpload,
    FormFieldSchema,
    FormulaField,
} from 'features/pipelines/blueprints/series/BlueprintItem.types';
import { getReachableBlueprints } from './blueprintReachability';
import {
    validateFormSchema,
    backfillLegacyFieldBounds,
} from 'features/pipelines/blueprints/dialog/Form/FormDesignerDialog.model';
import { MAX_BLUEPRINTS, MAX_STEPS_PER_BLUEPRINT } from 'features/pipelines/layout/Main/PipelinesLayout.model';

export const BLUEPRINT_EXPORT_VERSION = 1;
export const BLUEPRINT_IMPORT_EXTENSION = '.blueprint.json';

export interface BlueprintExportNormalStep {
    type: 'STEP';
    name: string;
    color: string | null;
    duration: number;
    doer_phones: string[];
    setting_async_mode: boolean;
    setting_inherit_time: boolean;
    setting_examine_timetable: boolean;
    setting_notify_doers: boolean;
    setting_choose_doer: boolean;
    setting_file_upload: PipelineFileUpload;
    setting_remarks: boolean;
    setting_record_location: boolean;
    setting_additional_duration: boolean;
    setting_utility_mode?: boolean;
    setting_yes_action: PipelineStepAction;
    setting_yes_jump_step_position: number | null;
    setting_no_action: PipelineStepAction;
    setting_no_jump_step_position: number | null;
    setting_skip_action?: PipelineStepAction;
    setting_skip_jump_step_position?: number | null;
}

export interface BlueprintExportLinkStep {
    type: 'LINK';
    name: string;
    color: string | null;
    link_index: number;
    setting_async_mode: boolean;
    setting_independent_schema: boolean;
    formula_data: FormulaField[] | null;
}

export type BlueprintExportStep = BlueprintExportNormalStep | BlueprintExportLinkStep;

export interface BlueprintExportItem {
    name: string;
    description: string;
    form_schema: FormFieldSchema[];
    steps: BlueprintExportStep[];
}

export interface BlueprintExportFile {
    version: number;
    blueprints: BlueprintExportItem[];
}

export function buildBlueprintExport(
    rootId: string,
    blueprints: PipelineBlueprintData[],
    employees: Employee[],
): BlueprintExportFile {
    const family = getReachableBlueprints(blueprints, rootId);
    const indexById = new Map(family.map((b, i) => [b.id, i]));
    const phoneById = new Map(employees.map((e) => [e.id, e.phone]));

    return {
        version: BLUEPRINT_EXPORT_VERSION,
        blueprints: family.map((b) => {
            const stepIndexById = new Map(b.steps.map((s, i) => [s.id, i]));
            const jumpPosition = (jumpStepId: string | null): number | null =>
                jumpStepId !== null ? (stepIndexById.get(jumpStepId) ?? null) : null;

            return {
                name: b.name,
                description: b.description,
                form_schema: backfillLegacyFieldBounds(b.form_schema),
                steps: b.steps.map((s): BlueprintExportStep =>
                    s.type === 'LINK'
                        ? {
                              type: 'LINK',
                              name: s.name,
                              color: s.color,
                              link_index: s.link_blueprint ? (indexById.get(s.link_blueprint.id) ?? -1) : -1,
                              setting_async_mode: s.setting_async_mode,
                              setting_independent_schema: s.setting_independent_schema,
                              formula_data: s.formula_data,
                          }
                        : {
                              type: 'STEP',
                              name: s.name,
                              color: s.color,
                              duration: s.duration,
                              doer_phones: (s.doer_ids ?? [])
                                  .map((id) => phoneById.get(id))
                                  .filter((p): p is string => !!p),
                              setting_async_mode: s.setting_async_mode,
                              setting_inherit_time: s.setting_inherit_time,
                              setting_examine_timetable: s.setting_examine_timetable,
                              setting_notify_doers: s.setting_notify_doers,
                              setting_choose_doer: s.setting_choose_doer,
                              setting_file_upload: s.setting_file_upload,
                              setting_remarks: s.setting_remarks,
                              setting_record_location: s.setting_record_location,
                              setting_additional_duration: s.setting_additional_duration,
                              setting_utility_mode: s.setting_utility_mode,
                              setting_yes_action: s.setting_yes_action,
                              setting_yes_jump_step_position:
                                  s.setting_yes_action === 'CONTINUE_JUMP'
                                      ? jumpPosition(s.setting_yes_jump_step_id)
                                      : null,
                              setting_no_action: s.setting_no_action,
                              setting_no_jump_step_position:
                                  s.setting_no_action === 'CONTINUE_JUMP'
                                      ? jumpPosition(s.setting_no_jump_step_id)
                                      : null,
                              setting_skip_action: s.setting_skip_action,
                              setting_skip_jump_step_position:
                                  s.setting_skip_action === 'CONTINUE_JUMP'
                                      ? jumpPosition(s.setting_skip_jump_step_id)
                                      : null,
                          },
                ),
            };
        }),
    };
}

export function downloadBlueprintExport(file: BlueprintExportFile): void {
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${Date.now()}${BLUEPRINT_IMPORT_EXTENSION}`;
    a.click();
    URL.revokeObjectURL(url);
}

export async function parseBlueprintImportFile(file: File): Promise<BlueprintExportFile> {
    if (!file.name.endsWith(BLUEPRINT_IMPORT_EXTENSION)) {
        throw new Error(`Please choose a "${BLUEPRINT_IMPORT_EXTENSION}" file.`);
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(await file.text());
    } catch {
        throw new Error('This file is not valid JSON.');
    }
    const blueprints = (parsed as Partial<BlueprintExportFile> | null)?.blueprints;
    if (!Array.isArray(blueprints) || blueprints.length === 0) {
        throw new Error('This file is not a valid blueprint export.');
    }
    return parsed as BlueprintExportFile;
}

const PHONE_REGEX = /^\d{10}$/;

const isActiveEmployee = (e: Employee): boolean => !e.is_deleted && !e.is_pending;
const COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function validateBlueprintImport(
    file: BlueprintExportFile,
    existingBlueprints: PipelineBlueprintData[],
    employees: Employee[],
): string[] {
    const errors: string[] = [];
    const items = file.blueprints;

    if (items.length > MAX_BLUEPRINTS) {
        errors.push(`A single import can contain at most ${MAX_BLUEPRINTS} blueprints.`);
    }
    if (existingBlueprints.length + items.length > MAX_BLUEPRINTS) {
        errors.push(`Importing ${items.length} blueprint(s) would exceed the ${MAX_BLUEPRINTS}-blueprint limit.`);
    }

    const activePhones = new Set(employees.filter(isActiveEmployee).map((e) => e.phone));
    const malformedPhones = new Set<string>();

    const graph = new Map<number, number[]>();
    const addEdge = (a: number, b: number) => {
        if (!graph.has(a)) graph.set(a, []);
        graph.get(a)!.push(b);
    };
    const isReachable = (from: number, to: number): boolean => {
        if (from === to) return true;
        const visited = new Set([from]);
        const queue = [from];
        while (queue.length > 0) {
            const current = queue.shift()!;
            for (const next of graph.get(current) ?? []) {
                if (next === to) return true;
                if (visited.has(next)) continue;
                visited.add(next);
                queue.push(next);
            }
        }
        return false;
    };

    items.forEach((item, index) => {
        const prefix = `Blueprint ${index + 1} ("${item.name || '—'}")`;
        if (typeof item.name !== 'string' || item.name.trim().length < 5 || item.name.length > 100) {
            errors.push(`${prefix}: name must be 5-100 characters.`);
        }
        if (
            typeof item.description !== 'string' ||
            item.description.trim().length < 10 ||
            item.description.length > 250
        ) {
            errors.push(`${prefix}: description must be 10-250 characters.`);
        }
        if (!Array.isArray(item.steps) || item.steps.length === 0) {
            errors.push(`${prefix}: must have at least one step.`);
            return;
        }
        if (item.steps.length > MAX_STEPS_PER_BLUEPRINT) {
            errors.push(`${prefix}: at most ${MAX_STEPS_PER_BLUEPRINT} steps allowed.`);
        }

        const requiresDuration = item.steps.some((s) => s.type === 'STEP' && s.setting_additional_duration);
        const requiresSerial = items.some(
            (other, otherIndex) =>
                otherIndex !== index &&
                other.steps.some((s) => s.type === 'LINK' && s.link_index === index && s.setting_independent_schema),
        );
        const formResult = validateFormSchema(item.form_schema, requiresDuration, requiresSerial);
        if (formResult.error) errors.push(`${prefix}: ${formResult.error}`);

        const jumpTargetClaimedBy = new Map<number, number>();
        const checkJumpPosition = (
            stepPrefix: string,
            label: 'Yes' | 'No' | 'Skip',
            stepIndex: number,
            position: number | null | undefined,
        ) => {
            if (position === null || position === undefined) return;
            if (
                !Number.isInteger(position) ||
                position <= stepIndex ||
                position >= item.steps.length ||
                position === stepIndex + 1
            ) {
                errors.push(`${stepPrefix}: invalid ${label} Step jump target.`);
                return;
            }
            const claimedBy = jumpTargetClaimedBy.get(position);
            if (claimedBy !== undefined && claimedBy !== stepIndex) {
                errors.push(`${stepPrefix}: ${label} Step target is already used as a jump target by another step.`);
                return;
            }
            jumpTargetClaimedBy.set(position, stepIndex);
        };

        item.steps.forEach((step, stepIndex) => {
            const stepPrefix = `${prefix}, step ${stepIndex + 1}`;
            if (typeof step.name !== 'string' || step.name.trim().length < 10 || step.name.length > 100) {
                errors.push(`${stepPrefix}: name must be 10-100 characters.`);
            }
            if (step.color !== null && !COLOR_REGEX.test(step.color)) {
                errors.push(`${stepPrefix}: invalid color.`);
            }
            if (step.type === 'LINK') {
                if (!Number.isInteger(step.link_index) || step.link_index < 0 || step.link_index >= items.length) {
                    errors.push(`${stepPrefix}: invalid link reference.`);
                    return;
                }
                if (step.link_index === index) {
                    errors.push(`${stepPrefix}: a step cannot link to its own blueprint.`);
                    return;
                }
                if (isReachable(index, step.link_index)) {
                    errors.push(
                        `${stepPrefix}: these blueprints are already connected through another link in the same family.`,
                    );
                    return;
                }
                addEdge(index, step.link_index);
                addEdge(step.link_index, index);
            } else {
                if (!step.setting_utility_mode && (!Number.isInteger(step.duration) || step.duration < 1)) {
                    errors.push(`${stepPrefix}: duration must be at least 1.`);
                }
                if (!Array.isArray(step.doer_phones) || step.doer_phones.length === 0 || step.doer_phones.length > 10) {
                    errors.push(`${stepPrefix}: must have 1-10 doers.`);
                } else {
                    step.doer_phones.forEach((phone) => {
                        if (!PHONE_REGEX.test(phone)) malformedPhones.add(phone);
                    });
                    if (!step.doer_phones.some((phone) => activePhones.has(phone))) {
                        errors.push(`${stepPrefix}: no doer matches an active employee.`);
                    }
                }
                if (step.setting_yes_action === 'CONTINUE_JUMP') {
                    checkJumpPosition(stepPrefix, 'Yes', stepIndex, step.setting_yes_jump_step_position);
                }
                if (step.setting_no_action === 'CONTINUE_JUMP') {
                    checkJumpPosition(stepPrefix, 'No', stepIndex, step.setting_no_jump_step_position);
                }
                if (step.setting_choose_doer && step.setting_skip_action === 'CONTINUE_JUMP') {
                    checkJumpPosition(stepPrefix, 'Skip', stepIndex, step.setting_skip_jump_step_position);
                }
            }
        });
    });

    if (malformedPhones.size > 0) {
        errors.push(`Invalid doer phone number(s): ${[...malformedPhones].join(', ')}.`);
    }

    return errors;
}

export function buildOptimisticSteps(
    item: BlueprintExportItem,
    itemIndex: number,
    tempIds: string[],
    items: BlueprintExportItem[],
    employees: Employee[],
): PipelineStep[] {
    const now = new Date().toISOString();
    const employeeByPhone = new Map(employees.filter(isActiveEmployee).map((e) => [e.phone, e]));
    const jumpTargetId = (targetPosition: number | null | undefined): string | null =>
        targetPosition !== null && targetPosition !== undefined && item.steps[targetPosition]
            ? `temp_step_${itemIndex}_${targetPosition}`
            : null;

    return item.steps.map((step, position) => {
        const id = `temp_step_${itemIndex}_${position}`;
        if (step.type === 'LINK') {
            return {
                id,
                position,
                name: step.name,
                color: step.color,
                type: 'LINK',
                duration: 0,
                setting_async_mode: step.setting_async_mode || step.setting_independent_schema,
                setting_inherit_time: false,
                setting_examine_timetable: false,
                setting_notify_doers: false,
                setting_choose_doer: false,
                setting_file_upload: 'DISABLED',
                setting_remarks: false,
                setting_record_location: false,
                setting_additional_duration: false,
                setting_utility_mode: false,
                setting_independent_schema: step.setting_independent_schema,
                formula_data: step.formula_data,
                setting_yes_action: 'CONTINUE_NEXT',
                setting_yes_jump_step_id: null,
                setting_no_action: 'STOP',
                setting_no_jump_step_id: null,
                setting_skip_action: 'CONTINUE_NEXT',
                setting_skip_jump_step_id: null,
                link_blueprint: { id: tempIds[step.link_index] ?? '', name: items[step.link_index]?.name ?? '' },
                doer_ids: [],
                created_at: now,
                updated_at: now,
            };
        }

        const doer_ids = step.doer_phones
            .map((phone) => employeeByPhone.get(phone)?.id)
            .filter((id): id is string => !!id);

        const yesJumpStepId =
            step.setting_yes_action === 'CONTINUE_JUMP' ? jumpTargetId(step.setting_yes_jump_step_position) : null;
        const noJumpStepId =
            step.setting_no_action === 'CONTINUE_JUMP' ? jumpTargetId(step.setting_no_jump_step_position) : null;
        const skipAction = step.setting_choose_doer ? (step.setting_skip_action ?? 'CONTINUE_NEXT') : 'CONTINUE_NEXT';
        const skipJumpStepId =
            skipAction === 'CONTINUE_JUMP' ? jumpTargetId(step.setting_skip_jump_step_position) : null;

        return {
            id,
            position,
            name: step.name,
            color: step.color,
            type: 'STEP',
            duration: step.duration,
            setting_async_mode: step.setting_async_mode,
            setting_inherit_time: step.setting_inherit_time,
            setting_examine_timetable: step.setting_examine_timetable,
            setting_notify_doers: step.setting_notify_doers,
            setting_choose_doer: step.setting_choose_doer,
            setting_file_upload: step.setting_file_upload,
            setting_remarks: step.setting_remarks,
            setting_record_location: step.setting_record_location,
            setting_additional_duration: step.setting_additional_duration,
            setting_utility_mode: step.setting_utility_mode ?? false,
            setting_independent_schema: false,
            formula_data: null,
            setting_yes_action:
                step.setting_yes_action === 'CONTINUE_JUMP' && !yesJumpStepId
                    ? 'CONTINUE_NEXT'
                    : step.setting_yes_action,
            setting_yes_jump_step_id: yesJumpStepId,
            setting_no_action:
                step.setting_no_action === 'CONTINUE_JUMP' && !noJumpStepId ? 'CONTINUE_NEXT' : step.setting_no_action,
            setting_no_jump_step_id: noJumpStepId,
            setting_skip_action: skipAction === 'CONTINUE_JUMP' && !skipJumpStepId ? 'CONTINUE_NEXT' : skipAction,
            setting_skip_jump_step_id: skipJumpStepId,
            link_blueprint: null,
            doer_ids,
            created_at: now,
            updated_at: now,
        };
    });
}
