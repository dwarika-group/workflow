import { locationResponseColumns, validLocationResponse } from 'util/formLocation';
import { formResponseLimitMessage } from './formResponseLimits';
import { WORKSPACE_REVISION_KEY } from 'modules/chainlists/workspace/workspace.constants';
import { redisRecord } from 'config/redisRecord.config';
import { REMINDER_CHAINLIST_REVISION, REMINDER_CHAINLIST_TASKS_REVISION } from 'modules/checklists/reminder.constants';
import { redis, getCacheRevision, singleFlight, jitter, REDIS_TTL } from 'config/cache.config';
import { err } from 'util/errors.util';
import type { HttpError } from 'util/errors.util';
import logger from 'util/logger.util';
import { isResolutionBlocked } from 'util/fileUpload.util';
import { isFormPasswordAccepted, isIndependentFormStep } from 'util/settings.util';
import {
    emitToPublicProject,
    emitToPublicProjectSockets,
    emitToUser,
    emitToUsers,
    emitFormInvalidation,
    listFormTargets,
    hasPublicFormListeners,
} from 'core/emitter';
import type { PublicFormMessage, PublicFormTarget } from 'core/socket';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { broadcastNewWorkspaceTasks } from './workspace/workspace.service';
import { FORM_TEXT_MAX_CHARS } from 'modules/pipelines/blueprints/blueprints.constants';
import { FORM_NON_TEXT_MAX_CHARS } from './chainlists.validation';
import {
    findBlueprintDoerIds,
    findChainlistsWriteEmployeeIds,
    findFamilyDoerIds,
    computeEffectiveDoerIds,
} from './chainlists.model';
import type { DoerMode } from './chainlists.model';
import { shapeRow, shapeProject, shapeTask, shapeFormSettings } from './timeline/timeline.view';
import { buildFamilyGraph, buildLinkGraph, findReachableIds, isReachable } from './timeline/timeline.reachability';
import { findProjectsByIds } from 'modules/pipelines/projects/projects.model';
import { shapeProject as shapePipelineProject } from 'modules/pipelines/projects/projects.view';
import {
    effectiveStepDuration,
    type CascadeContext,
    type CascadeNotification,
    type NewRowEvent,
} from './timeline/timeline.cascade';
import {
    spawnRow,
    shapeNewRow,
    sendLinkNotification,
    collectAnalyzeEmployeeIds,
    invalidateWorkspaceCaches,
    invalidateTimeline,
    wasPreviousStepContinued,
} from './timeline/timeline.service';
import type { PreviousStepState } from './timeline/timeline.service';
import {
    findProjectForUpdateCheck,
    findProjectBase,
    findProjectById,
    findProjectFormSetting,
    upsertProjectFormSetting,
    findPublicFormData,
    findProjectStartNumber,
    findBlueprintPublicFormData,
    findPublicFormDefinition,
    findLastSerialNumber,
    countProjectBlueprintRows,
    findBlueprintSteps,
    isEmployeeStepDoer,
    findLinkEdges,
    findTaskForResolve,
    findTaskForChooseDoer,
    findPreviousStepState,
    findLastExecutedStepState,
    resolveTaskWithCascade,
    resolveTaskDoerChoice,
    findTaskForFileUpload,
    changeTaskAttachments,
    findTaskForRemarks,
    saveTaskRemarks,
    changeRowFormData,
} from './timeline/timeline.model';
import type { TaskRow } from './timeline/timeline.model';
import {
    WORKSPACE_TASK_KEY,
    MAX_STEP_FILES,
    MAX_ROWS_PER_PROJECT_BLUEPRINT,
    PROJECTS_ALL_KEY,
    TIMELINE_BLUEPRINT_REVISION_KEY,
    PUBLIC_FORM_DEFINITION_KEY,
    PUBLIC_FORM_METADATA_KEY,
    PUBLIC_FORM_PROJECTS_REVISION_KEY,
} from './timeline/timeline.constants';
import type {
    ShapedProject,
    ProjectFormSettingInput,
    ProjectFormSettings,
    CreateTimelineRowResult,
    PublicFormResult,
    PublicFormNames,
    CascadeFinalizeResult,
    TaskFileResult,
    RowAttachmentResult,
    FormField,
    FormDataEntry,
    ResolvedProject,
    TaskAttachment,
    DoerChoice,
} from './timeline/timeline.types';
import {
    buildFormAttachmentShowUrl,
    uploadChainlistFile,
    deleteChainlistFile,
    deleteAllChainlistFiles,
    parseChainlistFilename,
} from 'util/storage.util';

type AttachmentType = 'photo' | 'document';

const PUBLIC_FORM_UPDATE_EVENT = 'chainlists:public-form:update';
const PUBLIC_FORM_UNAVAILABLE_EVENT = 'chainlists:public-form:unavailable';
const lockedPublicFormMessage = (names: PublicFormNames | null): PublicFormMessage => ({
    event: 'chainlists:public-form:locked',
    data: names ?? {},
});

const requireStepDoer = async (
    stepId: string,
    employeeId: string,
    chosenDoerId: string | null = null,
): Promise<void> => {
    if (chosenDoerId) {
        if (chosenDoerId !== employeeId) throw err('Not assigned to step.', 403);
        return;
    }
    if (!(await isEmployeeStepDoer(stepId, employeeId))) throw err('Not assigned to step.', 403);
};

const requireChooseDoerAccess = async (lastExecuted: PreviousStepState, employeeId: string): Promise<void> => {
    const allowed =
        !!lastExecuted &&
        (lastExecuted.doer_id
            ? lastExecuted.doer_id === employeeId
            : await isEmployeeStepDoer(lastExecuted.step_id, employeeId));
    if (!allowed) throw err('Cannot assign this step.', 403);
};

const requireFamilyDoer = async (blueprintId: string, employeeId: string): Promise<void> => {
    const doerIds = await findFamilyDoerIds(blueprintId);
    if (!doerIds.includes(employeeId)) {
        throw err('Not part of this family.', 403);
    }
};

const isBlueprintReachable = async (fromId: string, toId: string): Promise<boolean> => {
    if (fromId === toId) return true;
    const edges = await findLinkEdges();
    return isReachable(buildLinkGraph(edges), fromId, toId);
};

const resolveProjectForBlueprint = async (projectId: string, requestedBlueprintId: string | null) => {
    const project = await findProjectBase(projectId);
    if (!project) return null;
    const blueprintId = requestedBlueprintId ?? project.blueprint_id;
    const isRoot = project.blueprint_id === blueprintId;
    if (!isRoot && !(await isBlueprintReachable(project.blueprint_id, blueprintId))) {
        return null;
    }

    const blueprint = await findBlueprintSteps(blueprintId);
    if (!blueprint) return null;

    const formSetting = await findProjectFormSetting(projectId, blueprintId);

    return {
        id: project.id,
        isRoot,
        doer_mode: project.doer_mode,
        doer_list: project.doer_list,
        name: project.name,
        start_number: project.start_number,
        blueprint_id: blueprintId,
        setting_internal_form_enabled: formSetting?.setting_internal_form_enabled ?? false,
        setting_external_form_enabled: formSetting?.setting_external_form_enabled ?? false,
        setting_password_protect_form: formSetting?.setting_password_protect_form ?? null,
        serial_number_limit: formSetting?.serial_number_limit ?? null,
        date_limit: formSetting?.date_limit ?? null,
        blueprint: { name: blueprint.name, steps: blueprint.steps, form: blueprint.form },
    };
};

interface RawCascadeResult {
    tasks: TaskRow[];
    notifications: CascadeNotification[];
    newRows: NewRowEvent[];
    modifiedRow: NewRowEvent | null;
}

const invalidatePurgedReminderCounts = async (action: CascadeContext['yesAction']): Promise<void> => {
    if (action === 'PREVIOUS_PURGE' || action === 'RESTART_PURGE') {
        await redis.del(REMINDER_CHAINLIST_REVISION);
    }
};

const finalizeCascadeResult = async (
    projectId: string,
    { tasks, notifications, newRows, modifiedRow }: RawCascadeResult,
    previousDoerIds: string[] = [],
): Promise<CascadeFinalizeResult> => {
    await invalidateTimeline(projectId);
    notifications.forEach(sendLinkNotification);

    const shapedTasks = tasks.map(shapeTask);
    const shapedNewRows = newRows.map(shapeNewRow);
    const shapedModifiedRow = modifiedRow ? shapeNewRow(modifiedRow) : null;
    if (newRows.length > 0) await refreshPublicForms({ projectIds: [projectId] });

    const analyzeCandidates = [
        ...shapedTasks,
        ...shapedNewRows.flatMap((nr) => nr.row.points),
        ...(shapedModifiedRow ? shapedModifiedRow.row.points : []),
    ];
    const analyzeEmployeeIds = await collectAnalyzeEmployeeIds(analyzeCandidates);
    const newlyPlannedTaskIds = analyzeCandidates
        .filter((t) => t.planned_at !== null && t.resolution === null)
        .map((t) => t.id);
    const affectedDoerIds = [...new Set([...analyzeEmployeeIds, ...previousDoerIds])];
    await Promise.all([
        ...affectedDoerIds.map(invalidateAnalyze),
        affectedDoerIds.length > 0
            ? redis.del(...affectedDoerIds.map(REMINDER_CHAINLIST_TASKS_REVISION))
            : Promise.resolve(),
        invalidateWorkspaceCaches(analyzeCandidates.map((t) => t.blueprint_id)),
        broadcastNewWorkspaceTasks(newlyPlannedTaskIds),
        analyzeCandidates.length > 0
            ? redis.del(...analyzeCandidates.map((t) => WORKSPACE_TASK_KEY(t.id)))
            : Promise.resolve(),
    ]);

    return {
        project_id: projectId,
        tasks: shapedTasks,
        newRows: shapedNewRows,
        modifiedRow: shapedModifiedRow,
        analyzeEmployeeIds,
    };
};

const formNotFound = () => err('Form was not found in our system.', 404);

const loadPublicFormDefinition = async (blueprintId: string): Promise<PublicFormResult['form']> => {
    const revision = await getCacheRevision(TIMELINE_BLUEPRINT_REVISION_KEY);
    const key = PUBLIC_FORM_DEFINITION_KEY(blueprintId, revision);
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as PublicFormResult['form'];

    return singleFlight(key, async () => {
        const definition = await findPublicFormDefinition(blueprintId);
        if (!definition) throw formNotFound();
        await redisRecord.set(key, definition.form, jitter(REDIS_TTL));
        return definition.form;
    });
};

type PublicFormMetadata = PublicFormNames & { blueprint_id: string; isRoot: boolean };

const loadPublicFormMetadata = async (projectId: string, blueprintId: string | null): Promise<PublicFormMetadata> => {
    const [projectRevision, blueprintRevision] = await Promise.all([
        getCacheRevision(PUBLIC_FORM_PROJECTS_REVISION_KEY),
        getCacheRevision(TIMELINE_BLUEPRINT_REVISION_KEY),
    ]);
    const key = PUBLIC_FORM_METADATA_KEY(projectId, blueprintId, projectRevision, blueprintRevision);
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as PublicFormMetadata;

    return singleFlight(key, async () => {
        const project = await findPublicFormData(projectId);
        if (!project) throw formNotFound();

        const isRoot = !blueprintId || blueprintId === project.blueprint_id;
        let targetName = project.blueprint.name;
        if (isRoot) {
            if (project.blueprint.steps.length === 0) throw formNotFound();
        } else {
            if (!(await isBlueprintReachable(project.blueprint_id, blueprintId))) throw formNotFound();
            const child = await findBlueprintPublicFormData(blueprintId);
            if (!child?.steps.length || !child.linked_by_steps.some(isIndependentFormStep)) throw formNotFound();
            targetName = child.name;
        }

        const metadata = {
            project_name: project.name,
            blueprint_id: blueprintId ?? project.blueprint_id,
            blueprint_name: targetName,
            isRoot,
        };
        await redisRecord.set(key, metadata, jitter(REDIS_TTL));
        return metadata;
    });
};

const loadPublicForm = async (
    projectId: string,
    blueprintId: string | null,
): Promise<{ form: PublicFormResult; password: string | null }> => {
    const { isRoot, ...metadata } = await loadPublicFormMetadata(projectId, blueprintId);
    const targetBlueprintId = metadata.blueprint_id;
    const [{ _max }, formSetting, rowCount, targetForm, project] = await Promise.all([
        findLastSerialNumber(projectId, targetBlueprintId),
        findProjectFormSetting(projectId, targetBlueprintId),
        countProjectBlueprintRows(projectId, targetBlueprintId),
        loadPublicFormDefinition(targetBlueprintId),
        isRoot ? findProjectStartNumber(projectId) : null,
    ]);
    if (isRoot && !project) throw formNotFound();

    const enabled = formSetting?.setting_external_form_enabled ?? false;
    const nextFromRows = (_max.serial_number ?? 0) + 1;
    const nextSerial = project?.start_number ?? nextFromRows;
    const limitMessage = enabled
        ? formResponseLimitMessage(formSetting, Math.max(nextFromRows, nextSerial))
        : undefined;
    return {
        form: {
            ...metadata,
            form: enabled && !limitMessage ? targetForm : [],
            setting_external_form_enabled: enabled,
            max_entries_reached: rowCount >= MAX_ROWS_PER_PROJECT_BLUEPRINT,
            next_serial_number: nextSerial,
            response_limit_message: limitMessage,
        },
        password: enabled && !limitMessage ? (formSetting?.setting_password_protect_form ?? null) : null,
    };
};

export const fetchPublicForm = async (
    projectId: string,
    blueprintId: string | null = null,
    givenPassword: string | null = null,
): Promise<PublicFormResult> => {
    const { form, password } = await loadPublicForm(projectId, blueprintId);
    if (!isFormPasswordAccepted(password, givenPassword)) {
        throw err(givenPassword ? 'Password is incorrect.' : 'Password is required.', 401, {
            error: {
                form_password: givenPassword ? 'incorrect' : 'required',
                project_name: form.project_name,
                blueprint_name: form.blueprint_name,
            },
        });
    }
    return form;
};

export const requireAuthenticatedFormEntry = async (
    projectId: string,
    blueprintId: string | null,
    password: string | null,
) => {
    const project = await resolveProjectForBlueprint(projectId, blueprintId);
    if (!project || project.blueprint.steps.length === 0) throw formNotFound();
    if (!project.isRoot) await loadPublicFormMetadata(projectId, project.blueprint_id);
    if (!project.setting_internal_form_enabled) throw err('Form is not accepting responses.', 403);
    await checkFormResponseLimit(
        project.id,
        project.blueprint_id,
        project,
        project.isRoot ? project.start_number : null,
    );
    if (!isFormPasswordAccepted(project.setting_password_protect_form, password)) {
        throw err(password ? 'Password is incorrect.' : 'Password is required.', 403, {
            error: { form_password: password ? 'incorrect' : 'required' },
        });
    }
    return project;
};

const resolvePublicForm = async ({
    projectId,
    blueprintId,
}: PublicFormTarget): Promise<{
    message: PublicFormMessage;
    password: string | null;
    names: PublicFormNames | null;
} | null> => {
    try {
        const { form, password } = await loadPublicForm(projectId, blueprintId);
        return {
            message: { event: PUBLIC_FORM_UPDATE_EVENT, data: form },
            password,
            names: { project_name: form.project_name, blueprint_name: form.blueprint_name },
        };
    } catch (e) {
        if ((e as HttpError).code === 404) {
            return { message: { event: PUBLIC_FORM_UNAVAILABLE_EVENT, data: {} }, password: null, names: null };
        }
        logger.warn(`[PublicForm] Could not resolve ${projectId}/${blueprintId}: ${(e as Error).message}`);
        return null;
    }
};

export const resolvePublicFormMessage = async (
    target: PublicFormTarget,
    password: string | null = null,
): Promise<PublicFormMessage | null> => {
    const resolved = await resolvePublicForm(target);
    if (!resolved) return null;
    return isFormPasswordAccepted(resolved.password, password)
        ? resolved.message
        : lockedPublicFormMessage(resolved.names);
};

export const broadcastPublicFormUpdate = async (projectId: string, blueprintId: string): Promise<void> => {
    emitFormInvalidation(projectId, blueprintId);
    if (!hasPublicFormListeners(projectId, blueprintId)) return;
    const resolved = await resolvePublicForm({ projectId, blueprintId });
    if (!resolved) return;
    const { message, password, names } = resolved;
    if (password === null) return emitToPublicProject(projectId, blueprintId, message.event, message.data);
    await emitToPublicProjectSockets(projectId, blueprintId, (given) =>
        isFormPasswordAccepted(password, given) ? message : lockedPublicFormMessage(names),
    );
};

export const emitFormSettingChange = async (
    projectId: string,
    blueprintId: string,
    actorId: string | null = null,
): Promise<void> => {
    const [[project], writerIds] = await Promise.all([
        findProjectsByIds([projectId]),
        findChainlistsWriteEmployeeIds(),
    ]);
    const settings = project ? shapeFormSettings(project.form_settings)[blueprintId] : undefined;
    if (!project || !settings) return;
    const doerIds = computeEffectiveDoerIds(
        project.doer_mode,
        project.doer_list.map((d) => d.doer_id),
        await findBlueprintDoerIds(project.blueprint.id),
    );
    emitToUsers([...writerIds, ...doerIds, ...(actorId ? [actorId] : [])], 'chainlists:project:form-setting:modify', {
        project_id: projectId,
        blueprint_id: blueprintId,
        ...settings,
    });
};

export const refreshPublicForms = async ({
    projectIds,
    blueprintIds,
}: {
    projectIds?: string[];
    blueprintIds?: string[];
}): Promise<void> => {
    const targets = listFormTargets().filter(
        (target) =>
            (!projectIds || projectIds.includes(target.projectId)) &&
            (!blueprintIds || blueprintIds.includes(target.blueprintId)),
    );
    await Promise.all(targets.map((target) => broadcastPublicFormUpdate(target.projectId, target.blueprintId)));
};

export const refreshPublicFormsForBlueprints = async (blueprintIds: string[]): Promise<void> => {
    if (listFormTargets().length === 0) return;
    try {
        const familyGraph = buildFamilyGraph(await findLinkEdges());
        const familyIds = [...new Set(blueprintIds.flatMap((id) => findReachableIds(familyGraph, id)))];
        await refreshPublicForms({ blueprintIds: familyIds });
    } catch (e) {
        logger.warn(`[PublicForm] Could not refresh forms for blueprints: ${(e as Error).message}`);
    }
};

export const syncProjectAccessOnDoerListChange = async (
    projectId: string,
    blueprintId: string,
    oldMode: DoerMode,
    oldList: string[],
    newMode: DoerMode,
    newList: string[],
): Promise<void> => {
    const oldSet = new Set(oldList);
    const newSet = new Set(newList);
    const listUnchanged = oldSet.size === newSet.size && [...oldSet].every((id) => newSet.has(id));
    if (oldMode === newMode && listUnchanged) return;

    const [blueprintDoerIds, writeEmployeeIds] = await Promise.all([
        findBlueprintDoerIds(blueprintId),
        findChainlistsWriteEmployeeIds(),
    ]);
    const writeSet = new Set(writeEmployeeIds);

    const effectiveOld = computeEffectiveDoerIds(oldMode, oldList, blueprintDoerIds);
    const effectiveNew = computeEffectiveDoerIds(newMode, newList, blueprintDoerIds);

    const scoringChanged = [
        ...[...effectiveOld].filter((id) => !effectiveNew.has(id)),
        ...[...effectiveNew].filter((id) => !effectiveOld.has(id)),
    ];
    await Promise.all(scoringChanged.map(invalidateAnalyze));

    const lost = [...effectiveOld].filter((id) => !effectiveNew.has(id) && !writeSet.has(id));
    const gained = [...effectiveNew].filter((id) => !effectiveOld.has(id) && !writeSet.has(id));

    if (lost.length === 0 && gained.length === 0) return;

    lost.forEach((employeeId) => emitToUser(employeeId, 'chainlists:project:access:revoked', { id: projectId }));

    if (gained.length > 0) {
        const rows = await findProjectsByIds([projectId]);
        if (rows[0]) {
            const project = {
                ...shapePipelineProject(rows[0]),
                form_settings: shapeFormSettings(rows[0].form_settings),
            };
            gained.forEach((employeeId) => emitToUser(employeeId, 'chainlists:project:access:granted', { project }));
        }
    }
};

const isFieldRequired = (field: FormField): boolean =>
    field.type === 'duration' || field.type === 'serial' || field.required === true;

const validateFormData = (form: FormField[], formData: FormDataEntry[]) => {
    const fieldByLabel = new Map(form.map((field) => [field.label, field]));
    const seenLabels = new Set<string>();
    const failures: string[] = [];

    for (const entry of formData) {
        if (seenLabels.has(entry.label)) {
            failures.push(`Duplicate field named ${entry.label}.`);
            continue;
        }
        seenLabels.add(entry.label);

        const field = fieldByLabel.get(entry.label);
        if (!field) {
            failures.push(`Unrecognized field named ${entry.label}.`);
            continue;
        }

        const fail = (message: string) => failures.push(field.error || message);

        if (field.type === 'location') {
            if (!validLocationResponse(field, entry.data, isFieldRequired(field)))
                fail(`${field.label} has invalid location data.`);
            continue;
        }

        if (field.type === 'photos' || field.type === 'documents') {
            const urls = Array.isArray(entry.data) ? entry.data : null;
            if (urls === null) {
                fail(`${field.label} has invalid files.`);
                continue;
            }
            if (isFieldRequired(field) && urls.length === 0) {
                fail(`${field.label} is required.`);
                continue;
            }
            if (field.max !== undefined && urls.length > field.max) fail(`${field.label} exceeds file limit.`);
            continue;
        }

        if (typeof entry.data !== 'string') {
            failures.push(`${field.label} must contain text.`);
            continue;
        }
        const responseLimit =
            field.type === 'text'
                ? Math.max(0, Math.min(field.max ?? FORM_TEXT_MAX_CHARS, FORM_TEXT_MAX_CHARS))
                : field.type === 'number'
                  ? Math.max(0, Math.min(field.maxLength ?? FORM_NON_TEXT_MAX_CHARS, FORM_NON_TEXT_MAX_CHARS))
                  : FORM_NON_TEXT_MAX_CHARS;
        if (entry.data.length > responseLimit) {
            fail(`${field.label} is too long.`);
            continue;
        }
        const value = entry.data.trim();

        if (isFieldRequired(field) && value.length === 0) {
            fail(`${field.label} is required.`);
            continue;
        }
        if (value.length === 0) continue;

        if (field.type === 'options') {
            const allowed = (field.options ?? []).map((o) => String(o));
            if (!allowed.includes(value)) fail(`${field.label} option is invalid.`);
            continue;
        }

        if (field.type === 'duration' || field.type === 'number' || field.type === 'serial') {
            const allowDecimals = field.type === 'number' && field.decimal === true;
            const num = Number(value);
            const numeric = allowDecimals ? /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) : /^\d+$/.test(value);
            if (!numeric || !Number.isFinite(num)) {
                fail(`${field.label} must be numeric.`);
                continue;
            }
            if (field.type === 'number') {
                if (field.minLength !== undefined && value.length < field.minLength)
                    fail(`${field.label} is too short.`);
            }
            if (field.min !== undefined && num < field.min) fail(`${field.label} is too low.`);
            if (field.max !== undefined && num > field.max) fail(`${field.label} is too high.`);
            continue;
        }

        if (field.min !== undefined && value.length < field.min) fail(`${field.label} is too short.`);
        if (field.regex) {
            try {
                if (!new RegExp(field.regex).test(value)) fail(`${field.label} has invalid format.`);
            } catch {
                continue;
            }
        }
    }

    for (const field of form) {
        if (isFieldRequired(field) && !seenLabels.has(field.label)) {
            failures.push(`${field.label} is required.`);
        }
    }

    if (failures.length > 0) throw err(failures[0]!, 400);

    const locationsWithoutResponse = form
        .filter((field) => field.type === 'location' && !seenLabels.has(field.label))
        .flatMap((field) => locationResponseColumns(field, ''));
    const columns = formData.flatMap((entry) => {
        const field = fieldByLabel.get(entry.label)!;
        if (field.type === 'location') return locationResponseColumns(field, entry.data);
        return [{ type: field.type, label: entry.label, data: entry.data }];
    });
    return [...columns, ...locationsWithoutResponse];
};

export const addTimelineRow = async (
    projectId: string,
    formData: FormDataEntry[],
    blueprintId: string | null = null,
    employeeId: string | null = null,
    isWrite: boolean = false,
): Promise<CreateTimelineRowResult> => {
    let targetBlueprintId = blueprintId;
    if (!targetBlueprintId) {
        const base = await findProjectForUpdateCheck(projectId);
        if (!base) throw err('Project could not be found.', 404);
        targetBlueprintId = base.blueprint_id;
    }

    if (employeeId && !isWrite) await requireFamilyDoer(targetBlueprintId, employeeId);

    const project = await resolveProjectForBlueprint(projectId, targetBlueprintId);
    if (!project) throw err('Project could not be found.', 404);
    const formEnabled = employeeId ? project.setting_internal_form_enabled : project.setting_external_form_enabled;
    if (!formEnabled) throw err('Form not accepting responses.', 403);
    if (project.blueprint.steps.length === 0) throw err('Blueprint has no steps.', 409);
    return createRowForForm(project, formData, employeeId ? 'internal' : 'external');
};

export const checkFormResponseLimit = async (
    projectId: string,
    blueprintId: string,
    settings: Pick<ProjectFormSettings, 'serial_number_limit' | 'date_limit'>,
    startNumber: number | null,
) => {
    if (settings.serial_number_limit == null && !settings.date_limit) return;
    const maximum =
        settings.serial_number_limit == null
            ? null
            : (await findLastSerialNumber(projectId, blueprintId))._max.serial_number;
    const message = formResponseLimitMessage(settings, Math.max(startNumber ?? 1, (maximum ?? 0) + 1));
    if (message) throw err(message, 409);
};

export const checkFormEntryLimit = async (project: ResolvedProject): Promise<void> => {
    if ((await countProjectBlueprintRows(project.id, project.blueprint_id)) >= MAX_ROWS_PER_PROJECT_BLUEPRINT) {
        throw err('Blueprint entry limit reached.', 409);
    }
};

export const createRowForForm = async (
    project: ResolvedProject,
    formData: FormDataEntry[],
    submissionMode: 'internal' | 'external' = 'internal',
): Promise<CreateTimelineRowResult> => {
    await checkFormEntryLimit(project);

    const normalizedFormData = validateFormData(project.blueprint.form as unknown as FormField[], formData);

    const serialField = normalizedFormData.find((f) => f.type === 'serial');
    const serialNumberOverride =
        serialField && typeof serialField.data === 'string' && /^\d+$/.test(serialField.data)
            ? Number(serialField.data)
            : null;

    const { row, newRows, updatedTasks } = await spawnRow(project, {
        formData: normalizedFormData.filter((f) => f.type !== 'serial'),
        serialNumberOverride,
        submissionMode,
    });
    await refreshPublicForms({ projectIds: [project.id] });
    return {
        project_id: project.id,
        blueprint_id: project.blueprint_id,
        row: shapeRow(row),
        newRows: newRows.map(shapeNewRow),
        updatedTasks: updatedTasks.map(shapeTask),
    };
};

export const uploadPublicFormFiles = async (
    projectId: string,
    files: Express.Multer.File[] | undefined,
    type: AttachmentType,
    blueprintId: string,
): Promise<{ urls: string[] }> => {
    if (!files || files.length === 0) throw err('No files were provided here.', 422);

    const urls = await Promise.all(
        files.map(async (file) => {
            const result = await uploadChainlistFile(file, 'form', type);
            return buildFormAttachmentShowUrl(projectId, blueprintId, type, result.filename);
        }),
    );
    return { urls };
};

const buildTaskAttachmentShowUrl = (
    projectId: string,
    taskId: string,
    type: AttachmentType,
    filename: string,
): string => `/api/v1/chainlists/project/${projectId}/task/${taskId}/upload/${type}/${filename}/show`;

const resolveFormSettingTarget = async (
    id: string,
    blueprintId: string | null,
    isWrite: boolean,
    employeeId: string | null,
) => {
    const project = await findProjectBase(id);
    if (!project) throw err('Project could not be found.', 404);

    const targetBlueprintId = blueprintId ?? project.blueprint_id;
    if (!(await isBlueprintReachable(project.blueprint_id, targetBlueprintId)))
        throw err('Project could not be found.', 404);
    if (!isWrite) await requireFamilyDoer(targetBlueprintId, employeeId!);

    return { project, targetBlueprintId };
};

export const getFormLimitDefaults = async (
    id: string,
    blueprintId: string,
    isWrite: boolean,
    employeeId: string,
): Promise<{ next_serial_number: number }> => {
    const { project, targetBlueprintId } = await resolveFormSettingTarget(id, blueprintId, isWrite, employeeId);
    const { _max } = await findLastSerialNumber(id, targetBlueprintId);
    const startNumber = targetBlueprintId === project.blueprint_id ? project.start_number : null;
    return { next_serial_number: Math.max(startNumber ?? 1, (_max.serial_number ?? 0) + 1) };
};

export const setProjectFormSetting = async (
    id: string,
    settings: ProjectFormSettingInput,
    isWrite: boolean = true,
    employeeId: string | null = null,
    blueprintId: string | null = null,
): Promise<{ project: ShapedProject; blueprint_id: string }> => {
    const { targetBlueprintId } = await resolveFormSettingTarget(id, blueprintId, isWrite, employeeId);

    await upsertProjectFormSetting(id, targetBlueprintId, settings);
    const project = await findProjectById(id);
    if (!project) throw err('Project could not be found.', 404);

    const { invalidateProject } = await import('modules/pipelines/projects/projects.service');
    await Promise.all([redis.del(PROJECTS_ALL_KEY), invalidateProject()]);
    await broadcastPublicFormUpdate(id, targetBlueprintId);
    return { project: shapeProject(project), blueprint_id: targetBlueprintId };
};

export const resolveTaskSubmission = async (
    taskId: string,
    resolution: 'COMPLETED' | 'CANCELLED',
    employeeId: string,
    lat?: number,
    lng?: number,
): Promise<CascadeFinalizeResult> => {
    const existing = await findTaskForResolve(taskId);
    if (!existing) throw err('Task could not be found.', 404);
    await requireStepDoer(existing.step_id, employeeId, existing.doer_id);
    if (existing.step.setting_utility_mode) throw err('Utility steps cannot be resolved.', 409);
    if (existing.completed_at || existing.cancelled_at) throw err('Task has already been resolved.', 409);
    if (existing.planned_at === null) throw err('Task not active yet.', 409);
    const requireFilesIfNeeded = (attachments: TaskAttachment[]) => {
        if (isResolutionBlocked(existing.step.setting_file_upload, resolution, attachments.length > 0)) {
            throw err(`File required to ${resolution === 'COMPLETED' ? 'complete' : 'cancel'}.`, 422);
        }
    };
    requireFilesIfNeeded((existing.attachments as TaskAttachment[] | null) ?? []);
    if (existing.step.setting_record_location && (lat === undefined || lng === undefined)) {
        throw err('Location required for step.', 422);
    }

    const field = resolution === 'COMPLETED' ? 'completed_at' : 'cancelled_at';
    const at = new Date();
    const ctx: CascadeContext = {
        rowId: existing.row_id,
        position: existing.step.position,
        blueprintId: existing.blueprint_id,
        stepAsyncMode: existing.step.setting_async_mode,
        currentDuration: effectiveStepDuration(existing.step, existing.row.form_data),
        yesAction: existing.step.setting_yes_action,
        yesJumpStepId: existing.step.setting_yes_jump_step_id,
        noAction: existing.step.setting_no_action,
        noJumpStepId: existing.step.setting_no_jump_step_id,
        projectId: existing.project_id,
        projectName: existing.project.name,
        blueprintName: existing.blueprint.name,
        formData: existing.row.form_data,
        serialNumber: existing.row.serial_number,
    };
    const cascadeResult = await resolveTaskWithCascade(taskId, field, at, ctx, existing.doer_id, (attachments) => {
        requireFilesIfNeeded(attachments);
        return lat !== undefined && lng !== undefined
            ? [...attachments.filter((a) => a.type !== 'location'), { type: 'location' as const, lat, lng }]
            : undefined;
    });

    const action = resolution === 'COMPLETED' ? ctx.yesAction : ctx.noAction;
    if (!ctx.stepAsyncMode) await invalidatePurgedReminderCounts(action);

    return finalizeCascadeResult(existing.project_id, cascadeResult);
};

export const assignTaskDoer = async (
    taskId: string,
    doerChoice: DoerChoice,
    employeeId: string,
): Promise<CascadeFinalizeResult> => {
    const existing = await findTaskForChooseDoer(taskId);
    if (!existing) throw err('Task could not be found.', 404);
    if (!existing.step.setting_choose_doer) throw err('Choose Doer not enabled.', 409);
    if (existing.completed_at || existing.cancelled_at) throw err('Task has already been resolved.', 409);
    if (doerChoice.choice === 'DOER' && !existing.step.doers.some((d) => d.doer_id === doerChoice.employee_id)) {
        throw err('Not a doer of step.', 400);
    }

    const [previous, lastExecuted] = await Promise.all([
        findPreviousStepState(existing.row_id, existing.step.id, existing.step.position),
        findLastExecutedStepState(existing.row_id, existing.step.position),
    ]);
    await requireChooseDoerAccess(lastExecuted ?? previous, employeeId);
    if (existing.planned_at === null && !wasPreviousStepContinued(previous, existing.step.id)) {
        throw err('Step not reached yet.', 409);
    }

    const timingReference = lastExecuted ?? previous;

    const previousResolvedAt =
        existing.returned_at ??
        timingReference!.completed_at ??
        timingReference!.cancelled_at ??
        timingReference!.planned_at ??
        new Date();
    const previousPlannedAt = existing.returned_at ?? timingReference!.planned_at ?? previousResolvedAt;

    const ctx: CascadeContext = {
        rowId: existing.row_id,
        position: existing.step.position,
        blueprintId: existing.blueprint_id,
        step: existing.step,
        previousPlannedAt,
        previousResolvedAt,
        previousDuration: effectiveStepDuration(timingReference!.step, existing.row.form_data),
        projectId: existing.project_id,
        projectName: existing.project.name,
        blueprintName: existing.blueprint.name,
        formData: existing.row.form_data,
        serialNumber: existing.row.serial_number,
    };
    const cascadeResult = await resolveTaskDoerChoice(taskId, doerChoice, ctx, existing);
    if (doerChoice.choice === 'SKIP' && !existing.step.setting_async_mode) {
        await invalidatePurgedReminderCounts(existing.step.setting_skip_action);
    }

    const { previousDoerId, wasAssigned } = cascadeResult;
    const previousDoerIds = !wasAssigned
        ? []
        : previousDoerId
          ? [previousDoerId]
          : existing.step.doers.map((doer) => doer.doer_id);
    return finalizeCascadeResult(existing.project_id, cascadeResult, previousDoerIds);
};

export const updateTaskRemarks = async (
    taskId: string,
    remarks: string,
    employeeId: string,
): Promise<TaskFileResult> => {
    const existing = await findTaskForRemarks(taskId);
    if (!existing) throw err('Task could not be found.', 404);
    await requireStepDoer(existing.step_id, employeeId, existing.doer_id);
    if (!existing.step.setting_remarks) throw err('Remarks not enabled for step.', 409);
    if (existing.step.setting_utility_mode && existing.planned_at === null) throw err('Task not active yet.', 409);

    const task = await saveTaskRemarks(taskId, remarks.trim() || null);
    await Promise.all([
        redis.del(WORKSPACE_TASK_KEY(taskId), WORKSPACE_REVISION_KEY),
        invalidateTimeline(existing.project_id),
    ]);
    return { project_id: existing.project_id, task: shapeTask(task) };
};

export const addTaskAttachments = async (
    taskId: string,
    files: Express.Multer.File[] | undefined,
    type: AttachmentType,
    employeeId: string,
): Promise<TaskFileResult> => {
    if (!files || files.length === 0) throw err('No files were provided here.', 422);

    const existing = await findTaskForFileUpload(taskId);
    if (!existing) throw err('Task could not be found.', 404);
    await requireStepDoer(existing.step_id, employeeId, existing.doer_id);
    if (existing.step.setting_file_upload === 'DISABLED') throw err('File upload not enabled.', 409);
    if (existing.step.setting_utility_mode && existing.planned_at === null) throw err('Task not active yet.', 409);

    const currentAttachments = (existing.attachments as TaskAttachment[] | null) ?? [];
    if (currentAttachments.length + files.length > MAX_STEP_FILES) {
        throw err('File limit has been reached.', 409);
    }

    const uploaded = await Promise.all(
        files.map(async (file): Promise<Exclude<TaskAttachment, { type: 'location' }>> => {
            const result = await uploadChainlistFile(file, 'task', type);
            return {
                url: buildTaskAttachmentShowUrl(existing.project_id, taskId, type, result.filename),
                type,
            };
        }),
    );

    let task: TaskRow;
    try {
        ({ task } = await changeTaskAttachments(taskId, (attachments) => {
            if (attachments.length + uploaded.length > MAX_STEP_FILES) throw err('File limit has been reached.', 409);
            return [...attachments, ...uploaded];
        }));
    } catch (e) {
        await Promise.all(uploaded.map((a) => deleteChainlistFile('task', a.type, parseChainlistFilename(a.url))));
        throw e;
    }

    await Promise.all([
        redis.del(WORKSPACE_TASK_KEY(taskId), WORKSPACE_REVISION_KEY),
        invalidateTimeline(existing.project_id),
    ]);
    return { project_id: existing.project_id, task: shapeTask(task) };
};

export const removeTaskAttachment = async (
    taskId: string,
    type: AttachmentType,
    url: string,
): Promise<TaskFileResult> => {
    const existing = await findTaskForFileUpload(taskId);
    if (!existing) throw err('Task could not be found.', 404);

    const { task, changed } = await changeTaskAttachments(taskId, (attachments) => {
        const target = attachments.find((a) => a.type !== 'location' && a.url === url);
        if (!target) return undefined;
        if (target.type !== type) throw err('File type does not match.', 400);
        return attachments.filter((a) => a.type === 'location' || a.url !== url);
    });
    await Promise.all([
        redis.del(WORKSPACE_TASK_KEY(taskId), WORKSPACE_REVISION_KEY),
        changed && invalidateTimeline(existing.project_id),
        changed && deleteChainlistFile('task', type, parseChainlistFilename(url)),
    ]);
    return { project_id: existing.project_id, task: shapeTask(task) };
};

const attachmentFieldType = (type: AttachmentType): 'photos' | 'documents' =>
    type === 'photo' ? 'photos' : 'documents';

export const removeRowAttachment = async (
    rowId: string,
    type: AttachmentType,
    url: string,
): Promise<RowAttachmentResult> => {
    const fieldType = attachmentFieldType(type);
    const { row, changed } = await changeRowFormData(rowId, (stored) => {
        const formData = (stored as (FormDataEntry & Pick<FormField, 'type'>)[] | null) ?? [];
        let removed = false;
        const next = formData.map((field) => {
            if (field.type !== fieldType) return field;
            const urls = Array.isArray(field.data) ? field.data : [field.data];
            if (!urls.includes(url)) return field;
            removed = true;
            return { ...field, data: urls.filter((u) => u !== url) };
        });
        return removed ? next : undefined;
    });
    await Promise.all([
        row.tasks.length > 0 && redis.del(...row.tasks.map((t) => WORKSPACE_TASK_KEY(t.id))),
        changed && invalidateTimeline(row.project_id),
        changed && redis.del(WORKSPACE_REVISION_KEY),
        changed && deleteAllChainlistFiles('form', [url]),
    ]);
    return { project_id: row.project_id, blueprint_id: row.blueprint_id, row: shapeRow(row) };
};
