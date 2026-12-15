import { canReadPipelineRecord } from '../pipelines.access';
import { shapeProjectsWithForms } from 'modules/pipelines/projects/formSettings.service';
import { WORKSPACE_REVISION_KEY } from 'modules/chainlists/workspace/workspace.constants';
import { redisRecord } from 'config/redisRecord.config';
import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { redis, jitter, singleFlight, getCacheRevision } from 'config/cache.config';
import { blueprintSearchFields } from 'util/pipelineSearch';
import { TIMEZONE } from 'util/timezone.util';
import { paginatePipelineRows, searchPipelineRows, type PipelineOrder } from 'modules/pipelines/pipelines.list';
import {
    REDIS_TTL,
    MAX_BLUEPRINTS,
    MAX_STEPS_PER_BLUEPRINT,
    BLUEPRINTS_LIST_KEY,
    BLUEPRINTS_LIST_REVISION_KEY,
    UTILITY_STEP_FIXED_FIELDS,
} from './blueprints.constants';
import { PROJECT_LIST_REVISION_KEY } from 'modules/pipelines/projects/projects.constants';
import { findProjectsByIds } from 'modules/pipelines/projects/projects.model';
import { findRepeatingByBlueprintId } from 'modules/pipelines/repeating/repeating.model';
import { shapeRepeating } from 'modules/pipelines/repeating/repeating.view';
import type { ShapedRepeating } from 'modules/pipelines/repeating/repeating.types';
import { REPEATING_LIST_REVISION_KEY } from 'modules/pipelines/repeating/repeating.constants';
import { REMINDER_CHAINLIST_REVISION } from 'modules/checklists/reminder.constants';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import type { ShapedProject } from 'modules/pipelines/projects/projects.types';
import { findByPhones } from 'modules/employees/employees.model';
import { TIMELINE_BLUEPRINT_REVISION_KEY, WORKSPACE_TASK_KEY } from 'modules/chainlists/timeline/timeline.constants';
import { emitBlueprintSchema } from '../pipelines.socket';
import { refreshPublicForms, refreshPublicFormsForBlueprints } from 'modules/chainlists/chainlists.service';
import { err } from 'util/errors.util';
import { isIndependentFormStep } from 'util/settings.util';
import type { StepPayload, BlueprintRow } from './blueprints.model';
import {
    buildReverseLinkGraph,
    findReachableIds,
    isReachable,
} from 'modules/chainlists/timeline/timeline.reachability';
import type { LinkEdge } from 'modules/chainlists/timeline/timeline.reachability';
import type {
    ShapedBlueprint,
    CreateBody,
    UpdateBody,
    FormUpdateBody,
    StepCreateBody,
    FormField,
    FormulaField,
    BlueprintListResult,
    BlueprintSearchResult,
    RemoveBlueprintResult,
    AddStepResult,
    ModifyStepResult,
    RemoveStepResult,
    SwapStepsResult,
    ImportBody,
} from './blueprints.types';
import {
    blueprintExists,
    countBlueprints,
    countProjectsByBlueprint,
    countStepsLinkingTo,
    createBlueprintRow,
    createStep,
    deleteBlueprint,
    deleteRowsByIds,
    deleteStep,
    findBlueprintById,
    findBlueprints,
    findBlueprintProjectNames,
    findBlueprintsByIds,
    findFullStepsByIds,
    findLastStepPosition,
    findLinkedDescendantRows,
    findLinkEdges,
    findLinkedBySteps,
    findProjectIdsByBlueprint,
    findStepById,
    lockStepPositions,
    findStepsForJumpFixup,
    findTaskAttachmentsByStep,
    findTaskIdsByBlueprint,
    findTimelineRowsByBlueprint,
    resetStepContinuation,
    setStepContinuationJump,
    stepsRequireDurationField,
    updateStepPositions,
    syncFormAndCreateTasks,
    updateBlueprint,
    updateStepAndSyncForm,
} from './blueprints.model';
import { shapeBlueprint, shapeStep } from './blueprints.view';
import { queueChainlistFileDeletions, formAttachmentUrls } from 'util/storage.util';
import type { TaskAttachment } from 'modules/chainlists/timeline/timeline.types';

interface DirectedEdge {
    from: string;
    to: string;
}

const toDirectedEdges = (edges: LinkEdge[]): DirectedEdge[] =>
    edges
        .filter((e): e is LinkEdge & { link_blueprint_id: string } => !!e.link_blueprint_id)
        .map((e) => ({ from: e.blueprint_id, to: e.link_blueprint_id }));

const buildGraphFromEdges = (edges: DirectedEdge[], undirected: boolean): Map<string, string[]> => {
    const graph = new Map<string, string[]>();
    const addEdge = (a: string, b: string) => {
        if (!graph.has(a)) graph.set(a, []);
        graph.get(a)!.push(b);
    };
    for (const { from, to } of edges) {
        addEdge(from, to);
        if (undirected) addEdge(to, from);
    }
    return graph;
};

const connectedComponent = (graph: Map<string, string[]>, fromId: string): Set<string> => {
    const visited = new Set([fromId]);
    const queue = [fromId];
    while (queue.length > 0) {
        const current = queue.shift()!;
        for (const next of graph.get(current) ?? []) {
            if (visited.has(next)) continue;
            visited.add(next);
            queue.push(next);
        }
    }
    return visited;
};

const layerDepths = (directedGraph: Map<string, string[]>, roots: string[]): Map<string, number> => {
    const depth = new Map<string, number>();
    const queue: string[] = [];
    for (const root of roots) {
        if (depth.has(root)) continue;
        depth.set(root, 0);
        queue.push(root);
    }
    while (queue.length > 0) {
        const current = queue.shift()!;
        const currentDepth = depth.get(current)!;
        for (const next of directedGraph.get(current) ?? []) {
            if (depth.has(next)) continue;
            depth.set(next, currentDepth + 1);
            queue.push(next);
        }
    }
    return depth;
};

export const invalidateBlueprint = () =>
    redis.del(
        BLUEPRINTS_LIST_KEY,
        BLUEPRINTS_LIST_REVISION_KEY,
        TIMELINE_BLUEPRINT_REVISION_KEY,
        WORKSPACE_REVISION_KEY,
        REMINDER_CHAINLIST_REVISION,
    );

const IMPORT_TRANSACTION_OPTIONS = { timeout: 120_000, maxWait: 10_000 };

const invalidateProjectCaches = () => redis.del(PROJECT_LIST_REVISION_KEY);

const invalidateWorkspaceCaches = async (): Promise<void> => {
    await redis.del(WORKSPACE_REVISION_KEY);
};

const filterBlueprintsForAccess = (
    blueprints: ShapedBlueprint[],
    isWrite: boolean,
    employeeId: string | null,
): ShapedBlueprint[] =>
    blueprints.filter((blueprint) =>
        canReadPipelineRecord(
            isWrite,
            employeeId,
            blueprint.steps.flatMap((step) => step.doer_ids),
        ),
    );

const isFirstPosition = (position: number): boolean => position === 0;

const actionForPosition = <A extends string | undefined>(position: number, action: A, firstStepFallback: A): A =>
    isFirstPosition(position) && action === 'PREVIOUS_PURGE' ? firstStepFallback : action;

type ImportStep = ImportBody[number]['steps'][number];

const clampUtilityFileUpload = (value: StepPayload['setting_file_upload']): 'DISABLED' | 'OPTIONAL' =>
    !value || value === 'DISABLED' ? 'DISABLED' : 'OPTIONAL';

const normalizeIndependentLink = <T extends { type: string; setting_independent_form?: boolean }>(step: T): T =>
    step.type === 'LINK' && step.setting_independent_form
        ? { ...step, setting_async_mode: true, setting_forward_uploads: false }
        : step;

const clearSkipActionWithoutChooseDoer = (payload: StepPayload): StepPayload =>
    payload.setting_choose_doer
        ? payload
        : { ...payload, setting_skip_action: 'CONTINUE_NEXT', setting_skip_jump_step_id: null };

const normalizeStepPayload = (payload: StepPayload): StepPayload =>
    payload.type === 'STEP' && payload.setting_utility_mode
        ? {
              ...payload,
              ...UTILITY_STEP_FIXED_FIELDS,
              setting_yes_jump_step_id: null,
              setting_no_jump_step_id: null,
              setting_skip_jump_step_id: null,
              setting_file_upload: clampUtilityFileUpload(payload.setting_file_upload),
          }
        : clearSkipActionWithoutChooseDoer(normalizeIndependentLink(payload));

const normalizeImportStep = (step: ImportStep): ImportStep =>
    step.type === 'STEP' && step.setting_utility_mode
        ? {
              ...step,
              ...UTILITY_STEP_FIXED_FIELDS,
              setting_yes_jump_step_position: null,
              setting_no_jump_step_position: null,
              setting_skip_jump_step_position: null,
              setting_file_upload: clampUtilityFileUpload(step.setting_file_upload),
          }
        : step.type === 'STEP' && !step.setting_choose_doer
          ? { ...step, setting_skip_action: 'CONTINUE_NEXT', setting_skip_jump_step_position: null }
          : normalizeIndependentLink(step);

const validateJumpTarget = async (
    blueprintId: string,
    ownPosition: number,
    ownStepId: string | null,
    jumpStepId: string | null | undefined,
    label: 'Yes' | 'No' | 'Skip',
): Promise<void> => {
    if (!jumpStepId) return;
    const target = await findStepById(jumpStepId);
    if (!target || target.blueprint_id !== blueprintId || target.position <= ownPosition) {
        throw err(`${label} Step must come later.`, 422);
    }

    const siblingSteps = await findStepsForJumpFixup(blueprintId);
    const nextPosition = siblingSteps
        .map((s) => s.position)
        .filter((position) => position > ownPosition)
        .sort((a, b) => a - b)[0];
    if (target.position === nextPosition) {
        throw err(`${label} Step cannot be next.`, 422);
    }

    const isTaken = siblingSteps.some(
        (s) =>
            s.id !== ownStepId &&
            ((s.setting_yes_action === 'CONTINUE_JUMP' && s.setting_yes_jump_step_id === jumpStepId) ||
                (s.setting_no_action === 'CONTINUE_JUMP' && s.setting_no_jump_step_id === jumpStepId) ||
                (s.setting_skip_action === 'CONTINUE_JUMP' && s.setting_skip_jump_step_id === jumpStepId)),
    );
    if (isTaken) {
        throw err(`${label} Step already used elsewhere.`, 422);
    }
};

const fixupDanglingContinuationJumps = async (
    blueprintId: string,
    client: Prisma.TransactionClient = prisma,
): Promise<string[]> => {
    const steps = await findStepsForJumpFixup(blueprintId, client);
    const byId = new Map(steps.map((s) => [s.id, s]));
    const nextPositionOf = (position: number): number | undefined =>
        steps
            .map((s) => s.position)
            .filter((p) => p > position)
            .sort((a, b) => a - b)[0];
    const changedIds: string[] = [];

    for (const step of steps) {
        if (step.setting_yes_action === 'CONTINUE_JUMP') {
            const target = step.setting_yes_jump_step_id ? byId.get(step.setting_yes_jump_step_id) : undefined;
            if (!target || target.position <= step.position || target.position === nextPositionOf(step.position)) {
                await resetStepContinuation(step.id, 'yes', client);
                changedIds.push(step.id);
            }
        }
        if (step.setting_no_action === 'CONTINUE_JUMP') {
            const target = step.setting_no_jump_step_id ? byId.get(step.setting_no_jump_step_id) : undefined;
            if (!target || target.position <= step.position || target.position === nextPositionOf(step.position)) {
                await resetStepContinuation(step.id, 'no', client);
                changedIds.push(step.id);
            }
        }
        if (step.setting_skip_action === 'CONTINUE_JUMP') {
            const target = step.setting_skip_jump_step_id ? byId.get(step.setting_skip_jump_step_id) : undefined;
            if (!target || target.position <= step.position || target.position === nextPositionOf(step.position)) {
                await resetStepContinuation(step.id, 'skip', client);
                changedIds.push(step.id);
            }
        }
    }

    return [...new Set(changedIds)];
};

const MAX_POSITION_CONFLICT_RETRIES = 3;

const isPositionConflict = (e: unknown): boolean =>
    e instanceof Prisma.PrismaClientKnownRequestError &&
    e.code === 'P2002' &&
    (e.meta?.target as string[] | undefined)?.includes?.('position') === true;

const loadBlueprints = async (): Promise<ShapedBlueprint[]> => {
    const revision = await getCacheRevision(BLUEPRINTS_LIST_REVISION_KEY);
    const key = `${BLUEPRINTS_LIST_KEY}:${revision}`;
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as ShapedBlueprint[];

    return singleFlight(key, async () => {
        const rows = await findBlueprints({}, 'NEWEST');
        const shaped = rows.map(shapeBlueprint);
        await redisRecord.set(key, shaped, jitter(REDIS_TTL));
        return shaped;
    });
};

const visibleBlueprints = async (isWrite: boolean, employeeId: string | null) =>
    filterBlueprintsForAccess(await loadBlueprints(), isWrite, employeeId);

export const listBlueprintOptions = async (isWrite: boolean, employeeId: string) => ({
    blueprints: await visibleBlueprints(isWrite, employeeId),
});

export const listBlueprints = async (
    page: number,
    order: PipelineOrder,
    isWrite: boolean,
    employeeId: string,
): Promise<BlueprintListResult> => {
    const { items, pagination } = paginatePipelineRows(await visibleBlueprints(isWrite, employeeId), page, order, true);
    return { blueprints: items, pagination };
};

export const searchBlueprints = async (
    q: string,
    page: number,
    order: PipelineOrder,
    isWrite: boolean,
    employeeId: string | null,
): Promise<BlueprintSearchResult> => {
    const { items, pagination } = await searchPipelineRows({
        byName: true,
        revisionKeys: [BLUEPRINTS_LIST_REVISION_KEY, PROJECT_LIST_REVISION_KEY],
        isWrite,
        employeeId,
        q,
        order,
        page,
        load: async () => {
            const blueprints = await visibleBlueprints(isWrite, employeeId);
            if (!blueprints.length) return [];
            const names = new Map<string, string[]>();
            for (const project of await findBlueprintProjectNames(blueprints.map(({ id }) => id))) {
                const existing = names.get(project.blueprint_id);
                if (existing) existing.push(project.name);
                else names.set(project.blueprint_id, [project.name]);
            }
            return blueprints.map((blueprint) => ({ ...blueprint, project_names: names.get(blueprint.id) ?? [] }));
        },
        ids: (blueprint) => blueprint.steps.flatMap((step) => step.doer_ids),
        fields: (row, findPerson) => blueprintSearchFields(row, TIMEZONE, findPerson),
    });
    return { blueprints: items, pagination };
};

const shapeAffectedBlueprints = async (ids: (string | null | undefined)[]): Promise<ShapedBlueprint[]> => {
    const unique = [...new Set(ids)].filter((id): id is string => Boolean(id));
    if (unique.length === 0) return [];
    const found = await findBlueprintsByIds(unique);
    return found.map(shapeBlueprint);
};

export const shapeAffectedProjects = async (blueprintId: string): Promise<ShapedProject[]> => {
    const roots = findReachableIds(buildReverseLinkGraph(await findLinkEdges()), blueprintId);
    const ids = (await Promise.all(roots.map(findProjectIdsByBlueprint))).flat();
    return ids.length ? shapeProjectsWithForms(await findProjectsByIds([...new Set(ids)])) : [];
};

const nextRow = (form: FormField[]): number => {
    const rows = form.map((f) => f.row).filter((r): r is number => typeof r === 'number');
    return rows.length > 0 ? Math.max(...rows) + 1 : 1;
};

const buildDurationField = (form: FormField[]): FormField => ({
    label: 'Additional Duration',
    type: 'duration',
    row: nextRow(form),
    default: ['HOURS', 1],
    required: true,
});

const resolveDurationFieldForm = (form: unknown, requiresDuration: boolean): FormField[] | null => {
    const fields = form as FormField[];
    const hasDurationField = fields.some((f) => f.type === 'duration');
    if (requiresDuration === hasDurationField) return null;
    if (!requiresDuration) return fields.filter((f) => f.type !== 'duration');
    return [...fields, buildDurationField(fields)];
};

const syncDurationField = async (blueprintId: string, form: unknown): Promise<FormField[] | null> =>
    resolveDurationFieldForm(form, await stepsRequireDurationField(blueprintId));

const buildSerialField = (form: FormField[]): FormField => ({
    label: 'Serial Number',
    type: 'serial',
    row: nextRow(form),
    required: true,
});

const resolveSerialFieldForm = (form: unknown, requiresSerial: boolean): FormField[] | null => {
    const fields = form as FormField[];
    const hasSerialField = fields.some((f) => f.type === 'serial');
    if (requiresSerial === hasSerialField) return null;
    if (!requiresSerial) return fields.filter((f) => f.type !== 'serial');
    return [...fields, buildSerialField(fields)];
};

const blueprintRequiresSerialField = async (blueprintId: string): Promise<boolean> => {
    const linkedBySteps = await findLinkedBySteps(blueprintId);
    return linkedBySteps.some((s) => s.setting_independent_form);
};

const syncSerialField = async (blueprintId: string, form: unknown): Promise<FormField[] | null> =>
    resolveSerialFieldForm(form, await blueprintRequiresSerialField(blueprintId));

const syncLinkTargetSerialField = async (targetBlueprintId: string): Promise<boolean> => {
    const target = await findBlueprintById(targetBlueprintId);
    if (!target) return false;
    const nextForm = await syncSerialField(targetBlueprintId, target.form);
    if (!nextForm) return false;
    await updateBlueprint(targetBlueprintId, { form: nextForm as Prisma.InputJsonValue });
    await invalidateWorkspaceCaches();
    return true;
};

export const createBlueprint = async ({ name, description, form }: CreateBody): Promise<ShapedBlueprint> => {
    const count = await countBlueprints();
    if (count >= MAX_BLUEPRINTS) throw err('Blueprint limit has been reached.', 409);
    if ((form as FormField[]).some((f) => f.type === 'duration')) {
        throw err('Additional Duration not enabled.', 422);
    }
    if ((form as FormField[]).some((f) => f.type === 'serial')) {
        throw err('Independent Form not enabled.', 422);
    }

    const blueprint = await createBlueprintRow({ name, description, form });
    await invalidateBlueprint();
    return shapeBlueprint(blueprint);
};

export const importBlueprintFamily = async (rawItems: ImportBody): Promise<ShapedBlueprint[]> => {
    const items = rawItems.map((item) => ({ ...item, steps: item.steps.map(normalizeImportStep) }));
    const existingCount = await countBlueprints();
    if (existingCount + items.length > MAX_BLUEPRINTS) {
        throw err('Blueprint limit has been reached.', 409);
    }
    items.forEach((item, index) => {
        const form = item.form as FormField[];
        const hasDurationField = form.some((f) => f.type === 'duration');
        const requiresDuration = item.steps.some((s) => s.type === 'STEP' && s.setting_additional_duration);
        if (requiresDuration && !hasDurationField) {
            throw err('Duration field is required.', 422);
        }
        if (!requiresDuration && hasDurationField) {
            throw err('Remove duration field first.', 422);
        }

        const hasSerialField = form.some((f) => f.type === 'serial');
        const requiresSerial = items.some(
            (other, otherIndex) =>
                otherIndex !== index &&
                other.steps.some((s) => s.type === 'LINK' && s.link_index === index && s.setting_independent_form),
        );
        if (requiresSerial && !hasSerialField) {
            throw err('Serial field is required.', 422);
        }
        if (!requiresSerial && hasSerialField) {
            throw err('Remove serial field first.', 422);
        }
    });

    const localGraph = new Map<string, string[]>();
    const addLocalEdge = (a: string, b: string) => {
        if (!localGraph.has(a)) localGraph.set(a, []);
        localGraph.get(a)!.push(b);
    };
    items.forEach((item, index) => {
        item.steps.forEach((step) => {
            if (step.type !== 'LINK') return;
            if (step.link_index === index) throw err('Cannot link blueprint to itself.', 400);
            if (step.link_index >= items.length) throw err('Invalid link reference in payload.', 400);
            const from = String(index);
            const to = String(step.link_index);
            if (localGraph.get(from)?.includes(to) || isReachable(localGraph, to, from)) {
                throw err('Duplicate link or circular reference.', 409);
            }
            addLocalEdge(from, to);
        });
    });

    items.forEach((item, index) => {
        const jumpTargetClaimedBy = new Map<number, number>();
        const checkJumpPosition = (
            label: 'Yes' | 'No' | 'Skip',
            action: string,
            position: number | null,
            stepIndex: number,
        ) => {
            if (action !== 'CONTINUE_JUMP' || position === null) return;
            if (position <= stepIndex || position >= item.steps.length || position === stepIndex + 1) {
                throw err(`Blueprint ${index + 1}: invalid jump target.`, 422);
            }
            const claimedBy = jumpTargetClaimedBy.get(position);
            if (claimedBy !== undefined && claimedBy !== stepIndex) {
                throw err(`Blueprint ${index + 1}: duplicate jump target.`, 422);
            }
            jumpTargetClaimedBy.set(position, stepIndex);
        };
        item.steps.forEach((step, stepIndex) => {
            if (step.type !== 'STEP') return;
            checkJumpPosition('Yes', step.setting_yes_action, step.setting_yes_jump_step_position, stepIndex);
            checkJumpPosition('No', step.setting_no_action, step.setting_no_jump_step_position, stepIndex);
            checkJumpPosition('Skip', step.setting_skip_action, step.setting_skip_jump_step_position, stepIndex);
        });
    });

    const doerPhones = [
        ...new Set(items.flatMap((item) => item.steps.filter((s) => s.type === 'STEP').flatMap((s) => s.doer_phones))),
    ];
    const foundEmployees = doerPhones.length > 0 ? await findByPhones(doerPhones) : [];
    const employeeIdByPhone = new Map(foundEmployees.filter((e) => e.deleted_at === null).map((e) => [e.phone, e.id]));
    const activeDoerIds = (phones: string[]): string[] =>
        phones.map((phone) => employeeIdByPhone.get(phone)).filter((id): id is string => !!id);
    items.forEach((item, index) => {
        item.steps.forEach((step, stepIndex) => {
            if (step.type === 'STEP' && activeDoerIds(step.doer_phones).length === 0) {
                throw err(`Blueprint ${index + 1}: no active doer.`, 422);
            }
        });
    });

    const blueprintIds = await prisma.$transaction(async (tx) => {
        const rows: BlueprintRow[] = [];
        for (const item of items) {
            const row = await createBlueprintRow(
                { name: item.name, description: item.description, form: item.form },
                tx,
            );
            rows.push(row);
        }
        for (const [index, item] of items.entries()) {
            const blueprintId = rows[index]!.id;
            const stepIds: string[] = [];
            for (const [position, step] of item.steps.entries()) {
                if (step.type === 'LINK') {
                    const created = await createStep(
                        {
                            blueprint_id: blueprintId,
                            position,
                            type: 'LINK',
                            name: step.name,
                            color: step.color,
                            link_blueprint_id: rows[step.link_index]!.id,
                            setting_async_mode: step.setting_async_mode,
                            setting_independent_form: step.setting_independent_form,
                            setting_forward_uploads: step.setting_forward_uploads,
                            formula_data: step.formula_data,
                        },
                        tx,
                    );
                    stepIds.push(created.id);
                } else {
                    const created = await createStep(
                        {
                            blueprint_id: blueprintId,
                            position,
                            type: 'STEP',
                            name: step.name,
                            color: step.color,
                            duration: step.duration,
                            doer_ids: activeDoerIds(step.doer_phones),
                            setting_async_mode: step.setting_async_mode,
                            setting_inherit_time: isFirstPosition(position) ? false : step.setting_inherit_time,
                            setting_examine_timetable: step.setting_examine_timetable,
                            setting_notify_doers: step.setting_notify_doers,
                            setting_choose_doer: isFirstPosition(position) ? false : step.setting_choose_doer,
                            setting_remarks: step.setting_remarks,
                            setting_form_submit: step.setting_form_submit,
                            setting_file_upload: step.setting_file_upload,
                            setting_record_location: step.setting_record_location,
                            setting_additional_duration: step.setting_additional_duration,
                            setting_utility_mode: step.setting_utility_mode,
                            setting_yes_action: actionForPosition(
                                position,
                                step.setting_yes_action === 'CONTINUE_JUMP' ? 'CONTINUE_NEXT' : step.setting_yes_action,
                                'CONTINUE_NEXT',
                            ),
                            setting_no_action: actionForPosition(
                                position,
                                step.setting_no_action === 'CONTINUE_JUMP' ? 'CONTINUE_NEXT' : step.setting_no_action,
                                'STOP',
                            ),
                            setting_skip_action:
                                isFirstPosition(position) || step.setting_skip_action === 'CONTINUE_JUMP'
                                    ? 'CONTINUE_NEXT'
                                    : step.setting_skip_action,
                        },
                        tx,
                    );
                    stepIds.push(created.id);
                }
            }

            for (const [position, step] of item.steps.entries()) {
                if (step.type !== 'STEP') continue;
                if (step.setting_yes_action === 'CONTINUE_JUMP' && step.setting_yes_jump_step_position !== null) {
                    await setStepContinuationJump(
                        stepIds[position]!,
                        'yes',
                        stepIds[step.setting_yes_jump_step_position]!,
                        tx,
                    );
                }
                if (step.setting_no_action === 'CONTINUE_JUMP' && step.setting_no_jump_step_position !== null) {
                    await setStepContinuationJump(
                        stepIds[position]!,
                        'no',
                        stepIds[step.setting_no_jump_step_position]!,
                        tx,
                    );
                }
                if (
                    !isFirstPosition(position) &&
                    step.setting_skip_action === 'CONTINUE_JUMP' &&
                    step.setting_skip_jump_step_position !== null
                ) {
                    await setStepContinuationJump(
                        stepIds[position]!,
                        'skip',
                        stepIds[step.setting_skip_jump_step_position]!,
                        tx,
                    );
                }
            }
        }
        return rows.map((r) => r.id);
    }, IMPORT_TRANSACTION_OPTIONS);

    await invalidateBlueprint();
    const created = await findBlueprintsByIds(blueprintIds);
    return created.map(shapeBlueprint);
};

export const update = async (
    id: string,
    { name, description }: UpdateBody,
): Promise<{
    blueprint: ShapedBlueprint;
    affectedProjects: ShapedProject[];
    affectedRepeating: ShapedRepeating[];
}> => {
    const existing = await findBlueprintById(id);
    if (!existing) throw err('Blueprint could not be found.', 404);

    const blueprint = await updateBlueprint(id, { name, description });
    await redis.del(REPEATING_LIST_REVISION_KEY);
    const taskIds = await findTaskIdsByBlueprint(id);
    await Promise.all([
        invalidateBlueprint(),
        invalidateProjectCaches(),
        invalidateWorkspaceCaches(),
        taskIds.length > 0 ? redis.del(...taskIds.map((taskId) => WORKSPACE_TASK_KEY(taskId))) : Promise.resolve(),
    ]);
    await refreshPublicFormsForBlueprints([id]);
    const [affectedProjects, repeating] = await Promise.all([
        shapeAffectedProjects(id),
        findRepeatingByBlueprintId(id),
    ]);
    return { blueprint: shapeBlueprint(blueprint), affectedProjects, affectedRepeating: repeating.map(shapeRepeating) };
};

export const removeBlueprint = async (id: string): Promise<RemoveBlueprintResult | null> => {
    const existing = await findBlueprintById(id);
    if (!existing) return null;

    const projectCount = await countProjectsByBlueprint(id);
    if (projectCount > 0) throw err('Blueprint already has active projects.', 409);

    const linkedByCount = await countStepsLinkingTo(id);
    if (linkedByCount > 0) throw err('Blueprint is linked elsewhere.', 409);

    const linkTargetIds = existing.steps.filter((s) => s.type === 'LINK').map((s) => s.link_blueprint_id);

    try {
        if ((await deleteBlueprint(id)).count === 0) return null;
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
            throw err('Blueprint is in use.', 409);
        }
        throw error;
    }
    await invalidateBlueprint();
    const affectedBlueprints = await shapeAffectedBlueprints(linkTargetIds);
    return { affectedBlueprints };
};

export const updateForm = async (id: string, { form }: FormUpdateBody): Promise<ShapedBlueprint> => {
    const existing = await findBlueprintById(id);
    if (!existing) throw err('Blueprint could not be found.', 404);
    const linkedBySteps = existing.linked_by_steps ?? [];
    if (linkedBySteps.length > 0 && !linkedBySteps.some(isIndependentFormStep) && !existing._count.projects) {
        throw err('Blueprint is linked elsewhere.', 409);
    }

    const requiresDuration = await stepsRequireDurationField(id);
    const hasDurationField = (form as FormField[]).some((f) => f.type === 'duration');
    if (requiresDuration && !hasDurationField) {
        throw err('Duration field is required.', 422);
    }
    if (!requiresDuration && hasDurationField) {
        throw err('Remove duration field first.', 422);
    }

    const requiresSerial = linkedBySteps.some(isIndependentFormStep);
    const hasSerialField = (form as FormField[]).some((f) => f.type === 'serial');
    if (requiresSerial && !hasSerialField) {
        throw err('Serial field is required.', 422);
    }
    if (!requiresSerial && hasSerialField) {
        throw err('Remove serial field first.', 422);
    }

    const reservedLabels = new Set(
        linkedBySteps.flatMap((s) => ((s.formula_data as FormulaField[] | null) ?? []).map((f) => f.label)),
    );
    const collidingField = (form as FormField[]).find((f) => reservedLabels.has(f.label));
    if (collidingField) {
        throw err(`Label "${collidingField.label}" already exists.`, 422);
    }

    const blueprint = shapeBlueprint(await updateBlueprint(id, { form }));
    await Promise.all([invalidateBlueprint(), invalidateProjectCaches()]);
    await emitBlueprintSchema(blueprint);
    await refreshPublicForms({ blueprintIds: [id], schemaBlueprintIds: [id] });
    return blueprint;
};

const validateLinkTarget = async (
    blueprintId: string,
    linkBlueprintId: string,
    excludeStepId: string | null = null,
): Promise<void> => {
    if (linkBlueprintId === blueprintId) throw err('Cannot link blueprint to itself.', 400);
    if (!(await blueprintExists(linkBlueprintId))) throw err('Linked blueprint was not found.', 404);

    const rawEdges = await findLinkEdges(excludeStepId ?? undefined);
    const edges = toDirectedEdges(rawEdges);
    const sourceOutgoing = edges.filter((e) => e.from === blueprintId).map((e) => e.to);
    if (sourceOutgoing.includes(linkBlueprintId)) {
        throw err('Already linked to blueprint.', 409);
    }

    const fullUndirected = buildGraphFromEdges(edges, true);
    const rejectIfConnected = () => {
        if (isReachable(fullUndirected, blueprintId, linkBlueprintId)) {
            throw err('Blueprints are already linked together.', 409);
        }
    };

    if (sourceOutgoing.length === 0) {
        rejectIfConnected();
        return;
    }

    const edgesWithoutSource = edges.filter((e) => e.from !== blueprintId);
    const undirectedWithoutSource = buildGraphFromEdges(edgesWithoutSource, true);
    const familyOfTarget = connectedComponent(undirectedWithoutSource, linkBlueprintId);
    const priorTargetsInSameFamily = sourceOutgoing.filter((t) => familyOfTarget.has(t));
    if (priorTargetsInSameFamily.length === 0) {
        rejectIfConnected();
        return;
    }

    const directedWithoutSource = buildGraphFromEdges(edgesWithoutSource, false);
    const roots = [...familyOfTarget].filter((id) => !edgesWithoutSource.some((e) => e.to === id));
    const depths = layerDepths(directedWithoutSource, roots);
    const targetLayer = depths.get(linkBlueprintId);
    const sameLayer = targetLayer !== undefined && priorTargetsInSameFamily.every((t) => depths.get(t) === targetLayer);
    if (!sameLayer) {
        throw err('Must link from same layer.', 409);
    }
};

const invalidateAnalyzeForDoers = (...groups: { doer_id: string }[][]): Promise<void[]> =>
    Promise.all([...new Set(groups.flat().map((d) => d.doer_id))].map(invalidateAnalyze));

const assertNoLabelCollision = (formula_data: FormulaField[] | null | undefined, form: FormField[]): void => {
    if (!formula_data || formula_data.length === 0) return;
    const formLabels = new Set(form.map((f) => f.label));
    const colliding = formula_data.find((f) => formLabels.has(f.label));
    if (colliding) {
        throw err(`Label "${colliding.label}" already exists.`, 422);
    }
};

export const addBlueprintStep = async (blueprintId: string, payload: StepPayload): Promise<AddStepResult> => {
    const {
        type,
        doer_ids,
        name,
        color,
        duration,
        setting_async_mode,
        setting_inherit_time,
        setting_examine_timetable,
        setting_notify_doers,
        setting_choose_doer,
        setting_remarks,
        setting_form_submit,
        setting_file_upload,
        setting_record_location,
        setting_additional_duration,
        setting_utility_mode,
        setting_independent_form,
        setting_forward_uploads,
        formula_data,
        setting_yes_action,
        setting_yes_jump_step_id,
        setting_no_action,
        setting_no_jump_step_id,
        setting_skip_action,
        setting_skip_jump_step_id,
        link_blueprint_id,
    } = normalizeStepPayload(payload);
    const blueprint = await findBlueprintById(blueprintId);
    if (!blueprint) throw err('Blueprint could not be found.', 404);
    if (blueprint.steps.length >= MAX_STEPS_PER_BLUEPRINT) {
        throw err('Step limit has been reached.', 409);
    }
    if (type === 'LINK') {
        await validateLinkTarget(blueprintId, link_blueprint_id!);
        const target = await findBlueprintById(link_blueprint_id!);
        assertNoLabelCollision(formula_data, (target?.form ?? []) as FormField[]);
    }

    let step!: Awaited<ReturnType<typeof createStep>>;
    for (let attempt = 0; ; attempt += 1) {
        const { _max } = await findLastStepPosition(blueprintId);
        const position = (_max.position ?? -1) + 1;
        if (type === 'STEP') {
            if (setting_yes_action === 'CONTINUE_JUMP') {
                await validateJumpTarget(blueprintId, position, null, setting_yes_jump_step_id, 'Yes');
            }
            if (setting_no_action === 'CONTINUE_JUMP') {
                await validateJumpTarget(blueprintId, position, null, setting_no_jump_step_id, 'No');
            }
            if (!isFirstPosition(position) && setting_skip_action === 'CONTINUE_JUMP') {
                await validateJumpTarget(blueprintId, position, null, setting_skip_jump_step_id, 'Skip');
            }
        }
        try {
            step = await createStep({
                blueprint_id: blueprintId,
                position,
                type,
                doer_ids,
                name,
                color,
                duration,
                setting_async_mode,
                setting_inherit_time: isFirstPosition(position) ? false : setting_inherit_time,
                setting_examine_timetable,
                setting_notify_doers,
                setting_choose_doer: isFirstPosition(position) ? false : setting_choose_doer,
                setting_remarks,
                setting_form_submit,
                setting_file_upload,
                setting_record_location,
                setting_additional_duration,
                setting_utility_mode,
                setting_independent_form,
                setting_forward_uploads,
                formula_data,
                setting_yes_action: actionForPosition(position, setting_yes_action, 'CONTINUE_NEXT'),
                setting_yes_jump_step_id,
                setting_no_action: actionForPosition(position, setting_no_action, 'STOP'),
                setting_no_jump_step_id,
                setting_skip_action: isFirstPosition(position) ? 'CONTINUE_NEXT' : setting_skip_action,
                setting_skip_jump_step_id: isFirstPosition(position) ? null : setting_skip_jump_step_id,
                link_blueprint_id,
            });
            break;
        } catch (e) {
            if (!isPositionConflict(e) || attempt >= MAX_POSITION_CONFLICT_RETRIES) throw e;
        }
    }

    const nextForm = await syncDurationField(blueprintId, blueprint.form);
    const rows = await findTimelineRowsByBlueprint(blueprintId);
    const tasks = await syncFormAndCreateTasks(
        blueprintId,
        nextForm as Prisma.InputJsonValue | null,
        rows.map((row) => ({
            row_id: row.id,
            project_id: row.project_id,
            blueprint_id: blueprintId,
            step_id: step.id,
            planned_at: null,
        })),
    );

    if (type === 'LINK' && link_blueprint_id) await syncLinkTargetSerialField(link_blueprint_id);

    await Promise.all([
        invalidateBlueprint(),
        invalidateWorkspaceCaches(),
        invalidateProjectCaches(),
        invalidateAnalyzeForDoers(step.doers),
    ]);

    const affectedBlueprints = await shapeAffectedBlueprints([
        type === 'LINK' ? link_blueprint_id : null,
        nextForm ? blueprintId : null,
    ]);
    await refreshPublicFormsForBlueprints(
        [blueprintId, ...(type === 'LINK' && link_blueprint_id ? [link_blueprint_id] : [])],
        affectedBlueprints.map((blueprint) => blueprint.id),
    );
    const affectedProjects = await shapeAffectedProjects(blueprintId);
    return {
        step: shapeStep(step),
        tasks: tasks.map((t) => ({
            id: t.id,
            step_id: t.step_id,
            blueprint_id: t.blueprint_id,
            planned_at: t.planned_at,
            resolution: null,
            resolved_at: null,
            attachments: [],
            remarks: null,
            chosen_doer_id: null,
            linked_row_id: null,
            link_serial_number: null,
            link_form_data: null,
            row_id: t.row_id,
            project_id: t.project_id,
        })),
        affectedBlueprints,
        affectedProjects,
    };
};

export const modifyBlueprintStep = async (id: string, payload: StepPayload): Promise<ModifyStepResult> => {
    const {
        type,
        doer_ids,
        name,
        color,
        duration,
        setting_async_mode,
        setting_inherit_time,
        setting_examine_timetable,
        setting_notify_doers,
        setting_choose_doer,
        setting_remarks,
        setting_form_submit,
        setting_file_upload,
        setting_record_location,
        setting_additional_duration,
        setting_utility_mode,
        setting_independent_form,
        setting_forward_uploads,
        formula_data,
        setting_yes_action,
        setting_yes_jump_step_id,
        setting_no_action,
        setting_no_jump_step_id,
        setting_skip_action,
        setting_skip_jump_step_id,
        link_blueprint_id,
    } = normalizeStepPayload(payload);
    const existing = await findStepById(id);
    if (!existing) throw err('Step could not be found.', 404);
    if (type === 'LINK') {
        await validateLinkTarget(existing.blueprint_id, link_blueprint_id!, existing.id);
        const target = await findBlueprintById(link_blueprint_id!);
        assertNoLabelCollision(formula_data, (target?.form ?? []) as FormField[]);
    } else {
        if (setting_yes_action === 'CONTINUE_JUMP') {
            await validateJumpTarget(
                existing.blueprint_id,
                existing.position,
                existing.id,
                setting_yes_jump_step_id,
                'Yes',
            );
        }
        if (setting_no_action === 'CONTINUE_JUMP') {
            await validateJumpTarget(
                existing.blueprint_id,
                existing.position,
                existing.id,
                setting_no_jump_step_id,
                'No',
            );
        }
        if (!isFirstPosition(existing.position) && setting_skip_action === 'CONTINUE_JUMP') {
            await validateJumpTarget(
                existing.blueprint_id,
                existing.position,
                existing.id,
                setting_skip_jump_step_id,
                'Skip',
            );
        }
    }

    const { step, formChanged } = await updateStepAndSyncForm(
        id,
        {
            type,
            doer_ids,
            name,
            color,
            duration,
            setting_async_mode,
            setting_inherit_time: isFirstPosition(existing.position) ? false : setting_inherit_time,
            setting_examine_timetable,
            setting_notify_doers,
            setting_choose_doer: isFirstPosition(existing.position) ? false : setting_choose_doer,
            setting_remarks,
            setting_form_submit,
            setting_file_upload,
            setting_record_location,
            setting_additional_duration,
            setting_utility_mode,
            setting_independent_form,
            setting_forward_uploads,
            formula_data,
            setting_yes_action: actionForPosition(existing.position, setting_yes_action, 'CONTINUE_NEXT'),
            setting_yes_jump_step_id,
            setting_no_action: actionForPosition(existing.position, setting_no_action, 'STOP'),
            setting_no_jump_step_id,
            setting_skip_action: isFirstPosition(existing.position) ? 'CONTINUE_NEXT' : setting_skip_action,
            setting_skip_jump_step_id: isFirstPosition(existing.position) ? null : setting_skip_jump_step_id,
            link_blueprint_id,
        },
        existing.blueprint_id,
        (requiresDuration) => resolveDurationFieldForm(existing.blueprint.form, requiresDuration),
    );

    const newTargetId = type === 'LINK' ? link_blueprint_id : null;
    const linkTargetsToSync = [...new Set([existing.link_blueprint_id, newTargetId].filter((v): v is string => !!v))];
    await Promise.all(linkTargetsToSync.map((targetId) => syncLinkTargetSerialField(targetId)));

    await Promise.all([
        invalidateBlueprint(),
        invalidateProjectCaches(),
        invalidateWorkspaceCaches(),
        invalidateAnalyzeForDoers(existing.doers, step.doers),
    ]);

    const affectedBlueprints = await shapeAffectedBlueprints([
        existing.link_blueprint_id,
        type === 'LINK' ? link_blueprint_id : null,
        formChanged ? existing.blueprint_id : null,
    ]);
    await refreshPublicFormsForBlueprints(
        [existing.blueprint_id, ...linkTargetsToSync],
        affectedBlueprints.map((blueprint) => blueprint.id),
    );
    const affectedProjects = await shapeAffectedProjects(existing.blueprint_id);
    return { blueprint_id: existing.blueprint_id, step: shapeStep(step), affectedBlueprints, affectedProjects };
};

export const removeBlueprintStep = async (id: string): Promise<RemoveStepResult | null> => {
    const existing = await findStepById(id);
    if (!existing) return null;

    const tasksWithFiles = await findTaskAttachmentsByStep(id);
    const descendantRows =
        existing.type === 'LINK' ? await findLinkedDescendantRows(tasksWithFiles.map((t) => t.id)) : [];
    const filesByProject = new Map<string, { forms: string[]; steps: string[] }>();
    const filesFor = (projectId: string) => {
        let files = filesByProject.get(projectId);
        if (!files) {
            files = { forms: [], steps: [] };
            filesByProject.set(projectId, files);
        }
        return files;
    };
    const collectTaskFiles = (
        projectId: string,
        task: (typeof tasksWithFiles)[number] | (typeof descendantRows)[number]['tasks'][number],
    ) => {
        const files = filesFor(projectId);
        files.forms.push(...formAttachmentUrls(task.link?.form_data));
        for (const attachment of (task.attachments as TaskAttachment[] | null) ?? []) {
            if (attachment.type !== 'location') files.steps.push(attachment.url);
        }
    };
    tasksWithFiles.forEach((task) => collectTaskFiles(task.project_id, task));
    for (const row of descendantRows) {
        filesFor(row.project_id).forms.push(...formAttachmentUrls(row.form_data));
        row.tasks.forEach((task) => collectTaskFiles(row.project_id, task));
    }

    const [, deleted] = await deleteStep(id);
    if (deleted.count === 0) return null;
    if (descendantRows.length > 0) await deleteRowsByIds(descendantRows.map((row) => row.id));
    await Promise.all(
        [...filesByProject].flatMap(([projectId, { forms, steps }]) => [
            queueChainlistFileDeletions(projectId, 'forms', forms),
            queueChainlistFileDeletions(projectId, 'steps', steps),
        ]),
    );

    const nextForm = await syncDurationField(existing.blueprint_id, existing.blueprint.form);
    if (nextForm) await updateBlueprint(existing.blueprint_id, { form: nextForm });

    if (existing.type === 'LINK' && existing.link_blueprint_id) {
        await syncLinkTargetSerialField(existing.link_blueprint_id);
    }

    const fixedUpIds = await fixupDanglingContinuationJumps(existing.blueprint_id);

    await Promise.all([
        invalidateBlueprint(),
        invalidateProjectCaches(),
        invalidateWorkspaceCaches(),
        existing.link_blueprint_id ? invalidateWorkspaceCaches() : Promise.resolve(),
        invalidateAnalyzeForDoers(existing.doers),
    ]);

    const affectedBlueprints = await shapeAffectedBlueprints([
        existing.link_blueprint_id,
        nextForm || fixedUpIds.length > 0 ? existing.blueprint_id : null,
    ]);
    await refreshPublicFormsForBlueprints(
        [existing.blueprint_id, ...(existing.link_blueprint_id ? [existing.link_blueprint_id] : [])],
        affectedBlueprints.map((blueprint) => blueprint.id),
    );
    const affectedProjects = await shapeAffectedProjects(existing.blueprint_id);
    const removedRows = descendantRows.map((row) => ({
        id: row.id,
        project_id: row.project_id,
        blueprint_id: row.blueprint_id,
    }));
    return { blueprint_id: existing.blueprint_id, affectedBlueprints, affectedProjects, removedRows };
};

export const reorderBlueprintSteps = async (
    blueprintId: string,
    stepAId: string,
    stepBId: string,
    expectedStepIds: string[],
    mode: 'swap' | 'move',
): Promise<SwapStepsResult> => {
    if (stepAId === stepBId) throw err('Choose two different steps.', 400);

    const affectedIds = await prisma.$transaction(async (tx) => {
        const steps = await lockStepPositions(blueprintId, tx);
        const stepA = steps.find((step) => step.id === stepAId);
        const stepB = steps.find((step) => step.id === stepBId);
        if (!stepA || !stepB) throw err('Step could not be found.', 404);
        if (
            steps.length !== expectedStepIds.length ||
            steps.some((step, index) => step.id !== expectedStepIds[index])
        ) {
            throw err('Step order has changed.', 409);
        }

        const positionChange = (step: typeof stepA, newPosition: number) => ({
            id: step.id,
            oldPosition: step.position,
            newPosition,
        });
        const changes =
            mode === 'swap'
                ? [positionChange(stepA, stepB.position), positionChange(stepB, stepA.position)]
                : steps
                      .filter((step) => step.id !== stepAId)
                      .flatMap((step) => (step.id === stepBId ? [stepA, step] : [step]))
                      .map(positionChange)
                      .filter(({ oldPosition, newPosition }) => oldPosition !== newPosition);

        if (changes.length === 0) return [];
        await updateStepPositions(changes, tx);
        const fixedUpIds = await fixupDanglingContinuationJumps(blueprintId, tx);
        return [...new Set([...changes.map(({ id }) => id), ...fixedUpIds])];
    });

    if (affectedIds.length === 0) return { blueprint_id: blueprintId, steps: [] };
    const affectedSteps = await findFullStepsByIds(affectedIds);
    await invalidateBlueprint();
    return { blueprint_id: blueprintId, steps: affectedSteps.map(shapeStep) };
};
