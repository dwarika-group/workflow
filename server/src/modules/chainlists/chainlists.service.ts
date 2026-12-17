import { toFormDataJson } from 'util/formRecord.util';
import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { projectFormFields } from 'util/projectFormFields';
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
    projectAccessAllows,
    computeEffectiveDoerIds,
    isBlueprintStep,
    findRowStepTaskId,
    findStepFileTaskId,
} from './chainlists.model';
import type { DoerMode } from './chainlists.model';
import { shapeRow, shapeTask, shapeProject } from './timeline/timeline.view';
import { buildFamilyGraph, buildLinkGraph, findReachableIds, isReachable } from './timeline/timeline.reachability';
import { findProjectsByIds } from 'modules/pipelines/projects/projects.model';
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
    findProjectBase,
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
    changeFormAttachmentRows,
} from './timeline/timeline.model';
import { findProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import type { TaskRow } from './timeline/timeline.model';
import {
    WORKSPACE_TASK_KEY,
    MAX_STEP_FILES,
    MAX_ROWS_PER_PROJECT_BLUEPRINT,
    TIMELINE_BLUEPRINT_REVISION_KEY,
    PUBLIC_FORM_DEFINITION_KEY,
    PUBLIC_FORM_METADATA_KEY,
    PUBLIC_FORM_PROJECTS_REVISION_KEY,
} from './timeline/timeline.constants';
import type {
    ProjectFormSettings,
    CreateTimelineRowResult,
    PublicFormResult,
    PublicFormNames,
    CascadeFinalizeResult,
    TaskFileResult,
    FormField,
    FormDataEntry,
    ResolvedProject,
    TaskAttachment,
    DoerChoice,
} from './timeline/timeline.types';
import {
    isChainlistFile,
    uploadChainlistFiles,
    queueChainlistFileDeletions,
    locateChainlistFiles,
    toTaskAttachments,
    CHAINLIST_FOLDER_TYPE,
} from 'util/storage.util';
import type { ChainlistFile } from 'util/storage.util';

type AttachmentType = 'photo' | 'document';

const lockedPublicFormMessage = (names: PublicFormNames | null): PublicFormMessage => ({ kind: 'locked', names });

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

const isBlueprintReachable = async (fromId: string, toId: string): Promise<boolean> => {
    if (fromId === toId) return true;
    const edges = await findLinkEdges();
    return isReachable(buildLinkGraph(edges), fromId, toId);
};

const resolveProjectForBlueprint = async (projectId: string, blueprintId: string) => {
    const project = await findProjectBase(projectId);
    if (!project) return null;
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
        blueprint: { name: blueprint.name, steps: blueprint.steps, form: projectFormFields(blueprint.form, isRoot) },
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

const loadPublicFormDefinition = async (blueprintId: string): Promise<Prisma.JsonValue> => {
    const revision = await getCacheRevision(TIMELINE_BLUEPRINT_REVISION_KEY);
    const key = PUBLIC_FORM_DEFINITION_KEY(blueprintId, revision);
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as Prisma.JsonValue;

    return singleFlight(key, async () => {
        const definition = await findPublicFormDefinition(blueprintId);
        if (!definition) throw formNotFound();
        await redisRecord.set(key, definition.form, jitter(REDIS_TTL));
        return definition.form;
    });
};

type PublicFormMetadata = PublicFormNames & { blueprint_id: string; isRoot: boolean };

const loadPublicFormMetadata = async (projectId: string, blueprintId: string): Promise<PublicFormMetadata> => {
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

        const isRoot = blueprintId === project.blueprint_id;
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
            blueprint_id: blueprintId,
            blueprint_name: targetName,
            isRoot,
        };
        await redisRecord.set(key, metadata, jitter(REDIS_TTL));
        return metadata;
    });
};

const loadPublicForm = async (
    projectId: string,
    blueprintId: string,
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
            form: enabled && !limitMessage ? projectFormFields(targetForm, isRoot) : [],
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
    blueprintId: string,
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
    blueprintId: string,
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
            message: { kind: 'form', form },
            password,
            names: { project_name: form.project_name, blueprint_name: form.blueprint_name },
        };
    } catch (e) {
        if ((e as HttpError).code === 404) {
            return { message: { kind: 'gone' }, password: null, names: null };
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

export const broadcastPublicFormUpdate = async (
    projectId: string,
    blueprintId: string,
    notifyAuthenticated = true,
): Promise<void> => {
    if (notifyAuthenticated) emitFormInvalidation(projectId, blueprintId);
    if (!hasPublicFormListeners(projectId, blueprintId)) return;
    const resolved = await resolvePublicForm({ projectId, blueprintId });
    if (!resolved) return;
    const { message, password, names } = resolved;
    if (password === null) return emitToPublicProject(projectId, blueprintId, message);
    await emitToPublicProjectSockets(projectId, blueprintId, (given) =>
        isFormPasswordAccepted(password, given) ? message : lockedPublicFormMessage(names),
    );
};

export const refreshPublicForms = async ({
    projectIds,
    blueprintIds,
    schemaBlueprintIds = [],
}: {
    projectIds?: string[];
    blueprintIds?: string[];
    schemaBlueprintIds?: string[];
}): Promise<void> => {
    const targets = listFormTargets().filter(
        (target) =>
            (!projectIds || projectIds.includes(target.projectId)) &&
            (!blueprintIds || blueprintIds.includes(target.blueprintId)),
    );
    await Promise.all(
        targets.map((target) =>
            broadcastPublicFormUpdate(
                target.projectId,
                target.blueprintId,
                !schemaBlueprintIds.includes(target.blueprintId),
            ),
        ),
    );
};

export const refreshPublicFormsForBlueprints = async (
    blueprintIds: string[],
    schemaBlueprintIds: string[] = [],
): Promise<void> => {
    if (listFormTargets().length === 0) return;
    try {
        const familyGraph = buildFamilyGraph(await findLinkEdges());
        const familyIds = [...new Set(blueprintIds.flatMap((id) => findReachableIds(familyGraph, id)))];
        await refreshPublicForms({ blueprintIds: familyIds, schemaBlueprintIds });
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

    const [blueprintDoerIds, permissions] = await Promise.all([
        findBlueprintDoerIds(blueprintId),
        prisma.employeePermission.findMany({
            where: { name: 'CHAINLISTS', employee: { deleted_at: null } },
            select: { employee_id: true, status: true },
        }),
    ]);

    const effectiveOld = computeEffectiveDoerIds(oldMode, oldList, blueprintDoerIds);
    const effectiveNew = computeEffectiveDoerIds(newMode, newList, blueprintDoerIds);

    const scoringChanged = [
        ...[...effectiveOld].filter((id) => !effectiveNew.has(id)),
        ...[...effectiveNew].filter((id) => !effectiveOld.has(id)),
    ];
    await Promise.all(scoringChanged.map(invalidateAnalyze));

    const family = new Set(blueprintDoerIds);
    const access = (mode: DoerMode, list: Set<string>) =>
        new Set(
            permissions.flatMap(({ employee_id, status }) =>
                projectAccessAllows(status === 'WRITE', mode, list.has(employee_id), family.has(employee_id))
                    ? [employee_id]
                    : [],
            ),
        );
    const oldAccess = access(oldMode, oldSet);
    const newAccess = access(newMode, newSet);
    const lost = [...oldAccess].filter((id) => !newAccess.has(id));
    const gained = [...newAccess].filter((id) => !oldAccess.has(id));

    if (lost.length === 0 && gained.length === 0) return;

    lost.forEach((employeeId) => emitToUser(employeeId, 'chainlists:project:access:revoked', { id: projectId }));

    if (gained.length > 0) {
        const rows = await findProjectsByIds([projectId]);
        if (rows[0]) {
            const project = shapeProject(rows[0]);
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
            const location = entry.data;
            const textual =
                typeof location === 'string' || (location as unknown[]).every((part) => typeof part === 'string');
            if (!textual || !validLocationResponse(field, location as string | string[], isFieldRequired(field)))
                fail(`${field.label} has invalid location data.`);
            continue;
        }

        if (field.type === 'photos' || field.type === 'documents') {
            const files: unknown[] | null = Array.isArray(entry.data) ? entry.data : null;
            const type = CHAINLIST_FOLDER_TYPE[field.type];
            if (files === null || files.some((file) => !isChainlistFile(file) || file.type !== type)) {
                fail(`${field.label} has invalid files.`);
                continue;
            }
            if (isFieldRequired(field) && files.length === 0) {
                fail(`${field.label} is required.`);
                continue;
            }
            if (field.max !== undefined && files.length > field.max) fail(`${field.label} exceeds file limit.`);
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
        if (field.type === 'location') return locationResponseColumns(field, entry.data as string | string[]);
        const data =
            (field.type === 'photos' || field.type === 'documents') && Array.isArray(entry.data)
                ? (entry.data as ChainlistFile[]).map(({ type, name }) => ({ type, name }))
                : entry.data;
        return [{ type: field.type, label: entry.label, data }];
    });
    return [...columns, ...locationsWithoutResponse];
};

export const addTimelineRow = async (
    projectId: string,
    formData: FormDataEntry[],
    blueprintId: string,
): Promise<CreateTimelineRowResult> => {
    const project = await resolveProjectForBlueprint(projectId, blueprintId);
    if (!project) throw err('Project could not be found.', 404);
    if (!project.setting_external_form_enabled) throw err('Form not accepting responses.', 403);
    if (project.blueprint.steps.length === 0) throw err('Blueprint has no steps.', 409);
    return createRowForForm(project, formData, 'external');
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
        formData: normalizedFormData,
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
    blueprintId: string,
    files: Express.Multer.File[] | undefined,
    type: AttachmentType,
): Promise<{ files: ChainlistFile[] }> => {
    if (!files || files.length === 0) throw err('No files were provided here.', 422);

    return { files: await uploadChainlistFiles(files, { projectId, blueprintId }, type) };
};

export const requireBlueprintStep = async (blueprintId: string, stepId: string): Promise<void> => {
    if (!(await isBlueprintStep(blueprintId, stepId))) throw err('File could not be found.', 404);
};

export const resolveTaskSubmission = async (
    taskId: string,
    resolution: 'COMPLETED' | 'CANCELLED',
    employeeId: string,
    place?: { lat: number; lng: number; city?: string; area?: string },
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
    requireFilesIfNeeded(toTaskAttachments(existing.attachments));
    if (existing.step.setting_record_location && !place) {
        throw err('Location required for step.', 422);
    }

    const field = resolution === 'COMPLETED' ? 'completed_at' : 'cancelled_at';
    const at = new Date();
    const ctx: CascadeContext = {
        rowId: existing.row_id,
        position: existing.step.position,
        blueprintId: existing.blueprint_id,
        stepAsyncMode: existing.step.setting_async_mode,
        currentDuration: effectiveStepDuration(existing.step, toFormDataJson(existing.row.records)),
        yesAction: existing.step.setting_yes_action,
        yesJumpStepId: existing.step.setting_yes_jump_step_id,
        noAction: existing.step.setting_no_action,
        noJumpStepId: existing.step.setting_no_jump_step_id,
        projectId: existing.project_id,
        projectName: existing.project.name,
        blueprintName: existing.blueprint.name,
        formData: toFormDataJson(existing.row.records),
        serialNumber: existing.row.serial_number,
    };
    const cascadeResult = await resolveTaskWithCascade(taskId, field, at, ctx, existing.doer_id, (attachments) => {
        requireFilesIfNeeded(attachments);
        return place
            ? [
                  ...attachments.filter((a) => a.type !== 'location'),
                  {
                      type: 'location' as const,
                      lat: place.lat,
                      lng: place.lng,
                      city: place.city ?? '',
                      area: place.area ?? '',
                  },
              ]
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
        previousDuration: effectiveStepDuration(timingReference!.step, toFormDataJson(existing.row.records)),
        projectId: existing.project_id,
        projectName: existing.project.name,
        blueprintName: existing.blueprint.name,
        formData: toFormDataJson(existing.row.records),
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
    expectedRemarks: string | null,
): Promise<TaskFileResult> => {
    const existing = await findTaskForRemarks(taskId);
    if (!existing) throw err('Task could not be found.', 404);
    await requireStepDoer(existing.step_id, employeeId, existing.doer_id);
    if (!existing.step.setting_remarks) throw err('Remarks not enabled for step.', 409);
    if (existing.step.setting_utility_mode && existing.planned_at === null) throw err('Task not active yet.', 409);

    const task = await saveTaskRemarks(taskId, remarks.trim() || null, expectedRemarks, existing.doer_id);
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

    const currentAttachments = toTaskAttachments(existing.attachments);
    if (currentAttachments.length + files.length > MAX_STEP_FILES) {
        throw err('File limit has been reached.', 409);
    }

    const folder = { projectId: existing.project_id, blueprintId: existing.blueprint_id, stepId: existing.step_id };
    const uploaded = await uploadChainlistFiles(files, folder, type);

    let task: TaskRow;
    try {
        const updated = await changeTaskAttachments(taskId, (attachments) => {
            if (attachments.length + uploaded.length > MAX_STEP_FILES) throw err('File limit has been reached.', 409);
            return [...attachments, ...uploaded];
        });
        if (!updated) throw err('Task could not be found.', 404);
        task = updated.task;
    } catch (e) {
        await queueChainlistFileDeletions(locateChainlistFiles(folder, uploaded));
        throw e;
    }

    await Promise.all([
        redis.del(WORKSPACE_TASK_KEY(taskId), WORKSPACE_REVISION_KEY),
        invalidateTimeline(existing.project_id),
    ]);
    return { project_id: existing.project_id, task: shapeTask(task) };
};

export const addStepAttachments = async (
    location: { projectId: string; blueprintId: string; rowId: string; stepId: string },
    files: Express.Multer.File[] | undefined,
    type: AttachmentType,
    employeeId: string,
): Promise<TaskFileResult> => {
    const taskId = await findRowStepTaskId(location.projectId, location.blueprintId, location.rowId, location.stepId);
    if (!taskId) throw err('Task could not be found.', 404);
    return addTaskAttachments(taskId, files, type, employeeId);
};

export const removeStepAttachment = async (
    location: { projectId: string; blueprintId: string; stepId: string },
    type: AttachmentType,
    filename: string,
): Promise<(TaskFileResult & { changed: boolean }) | null> => {
    const taskId = await findStepFileTaskId(location.projectId, location.blueprintId, location.stepId, filename);
    return taskId ? removeTaskAttachment(location.projectId, taskId, type, filename) : null;
};

export const removeTaskAttachment = async (
    projectId: string,
    taskId: string,
    type: AttachmentType,
    filename: string,
): Promise<(TaskFileResult & { changed: boolean }) | null> => {
    const existing = await findTaskForFileUpload(taskId);
    if (!existing) return null;
    if (existing.project_id !== projectId) throw err('Task could not be found.', 404);

    const result = await changeTaskAttachments(taskId, (attachments) => {
        const target = attachments.find((a): a is ChainlistFile => a.type !== 'location' && a.name === filename);
        if (!target) return undefined;
        if (target.type !== type) throw err('File type does not match.', 400);
        return attachments.filter((a) => a.type === 'location' || a.name !== filename);
    });
    if (!result) return null;
    const { task, changed } = result;
    await Promise.all([
        redis.del(WORKSPACE_TASK_KEY(taskId), WORKSPACE_REVISION_KEY),
        changed && invalidateTimeline(existing.project_id),
        changed &&
            queueChainlistFileDeletions([
                {
                    projectId,
                    blueprintId: existing.blueprint_id,
                    stepId: existing.step_id,
                    type,
                    name: filename,
                },
            ]),
    ]);
    return { project_id: existing.project_id, task: shapeTask(task), changed };
};

const attachmentFieldType = (type: AttachmentType): 'photos' | 'documents' =>
    type === 'photo' ? 'photos' : 'documents';

export const removeFormAttachment = async (
    projectId: string,
    blueprintId: string,
    type: AttachmentType,
    filename: string,
) => {
    const fieldType = attachmentFieldType(type);
    const rows = await changeFormAttachmentRows(projectId, blueprintId, filename, (stored) => {
        const formData = (stored as (FormDataEntry & Pick<FormField, 'type'>)[] | null) ?? [];
        let removed = false;
        const next = formData.map((field) => {
            if (field.type !== fieldType || !Array.isArray(field.data)) return field;
            const files: unknown[] = field.data;
            const remaining = files.filter((file) => !isChainlistFile(file) || file.name !== filename);
            if (remaining.length === files.length) return field;
            removed = true;
            return { ...field, data: remaining };
        });
        return removed ? (next as Prisma.JsonValue) : undefined;
    });
    if (rows.length === 0) return [];
    const taskKeys = rows.flatMap(({ tasks }) => tasks.map(({ id }) => WORKSPACE_TASK_KEY(id)));
    await Promise.all([
        redis.del(WORKSPACE_REVISION_KEY, ...taskKeys),
        invalidateTimeline(projectId),
        queueChainlistFileDeletions([{ projectId, blueprintId, type, name: filename }]),
    ]);
    return rows.map(shapeRow);
};
