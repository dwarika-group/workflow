import { collectAnalyzeEmployeeIds } from 'modules/chainlists/timeline/timeline.service';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { WORKSPACE_REVISION_KEY } from 'modules/chainlists/workspace/workspace.constants';
import { redisRecord } from 'config/redisRecord.config';
import { prisma } from 'config/database.config';
import { REMINDER_CHAINLIST_REVISION } from 'modules/checklists/reminder.constants';
import { redis, jitter, singleFlight, getCacheRevision } from 'config/cache.config';
import { projectSearchFields } from 'util/pipelineSearch';
import { TIMEZONE } from 'util/timezone.util';
import { paginatePipelineRows, searchPipelineRows, type PipelineOrder } from 'modules/pipelines/pipelines.list';
import { REDIS_TTL, PROJECT_LIST_KEY, PROJECT_LIST_REVISION_KEY } from './projects.constants';
import { invalidateBlueprint } from 'modules/pipelines/blueprints/blueprints.service';
import type { LinkEdge } from 'modules/chainlists/timeline/timeline.reachability';
import {
    PUBLIC_FORM_PROJECTS_REVISION_KEY,
    TIMELINE_PROJECT_REVISION_KEY,
} from 'modules/chainlists/timeline/timeline.constants';
import { refreshPublicForms, syncProjectAccessOnDoerListChange } from 'modules/chainlists/chainlists.service';
import { emitToUsers } from 'core/emitter';
import { chainlistProjectRecipients } from 'modules/chainlists/chainlists.socket';
import { shapeProject as shapeTimelineProject } from 'modules/chainlists/timeline/timeline.view';
import { canReadPipelineRecord } from '../pipelines.access';
import { pipelineRecipients } from '../pipelines.socket';
import { setProjectFormSetting, emitFormSettingChange, shapeProjectsWithForms } from './formSettings.service';
import { err } from 'util/errors.util';
import type {
    ShapedProject,
    ProjectCreateItem,
    ProjectUpdateBody,
    ProjectFormSettingUpdateBody,
    ProjectSearchResult,
    RemoveProjectResult,
} from './projects.types';
import { findRepeatingByProjectId } from 'modules/pipelines/repeating/repeating.model';
import { REPEATING_LIST_REVISION_KEY } from 'modules/pipelines/repeating/repeating.constants';
import { shapeRepeating } from 'modules/pipelines/repeating/repeating.view';
import type { ShapedRepeating } from 'modules/pipelines/repeating/repeating.types';
import {
    countProjectsByBlueprint,
    createProjectsTx,
    deleteProjectRow,
    findBlueprintsLinkStatus,
    findProjectFilesForDelete,
    findProjectForUpdateCheck,
    findProjects,
    findProjectsByIds,
    updateProjectRow,
} from './projects.model';
import { queueChainlistFileDeletions, formAttachmentUrls } from 'util/storage.util';
import type { TaskAttachment } from 'modules/chainlists/timeline/timeline.types';

export const invalidateProject = () =>
    redis.del(PROJECT_LIST_REVISION_KEY, REMINDER_CHAINLIST_REVISION, WORKSPACE_REVISION_KEY);

export const emitProjectChange = async (action: 'create' | 'modify', project: ShapedProject) => {
    const [pipeline, chainlists, [row]] = await Promise.all([
        pipelineRecipients(project.doer_ids),
        chainlistProjectRecipients(project.id),
        findProjectsByIds([project.id]),
    ]);
    emitToUsers(pipeline, `pipelines:project:${action}`, { project });
    if (row) emitToUsers(chainlists, `chainlists:project:${action}`, { project: shapeTimelineProject(row) });
};

export const broadcastProjectUpdate = async (id: string): Promise<void> => {
    await invalidateProject();
    const [project] = await shapeProjectsWithForms(await findProjectsByIds([id]));
    if (project) await emitProjectChange('modify', project);
};

export const updateProjectFormSetting = async (
    id: string,
    blueprintId: string,
    settings: ProjectFormSettingUpdateBody,
) => {
    const setting = await setProjectFormSetting(id, blueprintId, settings);
    const [project] = await shapeProjectsWithForms(await findProjectsByIds([id]));
    if (!project) throw err('Project could not be found.', 404);
    const shaped = project;
    await emitProjectChange('modify', shaped);
    await emitFormSettingChange(id, blueprintId);
    return { project: shaped, setting };
};

const loadProjects = async (): Promise<ShapedProject[]> => {
    const revision = await getCacheRevision(PROJECT_LIST_REVISION_KEY);
    const key = PROJECT_LIST_KEY(revision);
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as ShapedProject[];

    return singleFlight(key, async () => {
        const projects = await shapeProjectsWithForms(await findProjects({}, 'NEWEST'));
        await redisRecord.set(key, projects, jitter(REDIS_TTL));
        return projects;
    });
};

const visibleProjects = async (isWrite: boolean, employeeId: string | null): Promise<ShapedProject[]> => {
    const projects = await loadProjects();
    return projects.filter((project) => canReadPipelineRecord(isWrite, employeeId, project.doer_ids));
};

export const fetchProjects = async (
    page: number = 1,
    isWrite: boolean = true,
    employeeId: string | null = null,
    order: PipelineOrder = 'NEWEST',
): Promise<ProjectSearchResult> => {
    const { items, pagination } = paginatePipelineRows(await visibleProjects(isWrite, employeeId), page, order, true);
    return { projects: items, pagination };
};

export const queryProjects = async (
    q: string,
    page: number,
    order: PipelineOrder,
    isWrite: boolean,
    employeeId: string | null,
): Promise<ProjectSearchResult> => {
    const { items, pagination } = await searchPipelineRows({
        byName: true,
        revisionKeys: [PROJECT_LIST_REVISION_KEY],
        isWrite,
        employeeId,
        q,
        order,
        page,
        load: () => visibleProjects(isWrite, employeeId),
        ids: (project) => [...project.doer_ids, ...project.doer_list],
        fields: (row, findPerson) => projectSearchFields(row, TIMEZONE, findPerson),
    });
    return { projects: items, pagination };
};

export const createProjects = async (items: ProjectCreateItem[]): Promise<ShapedProject[]> => {
    const blueprintIds = [...new Set(items.map((item) => item.blueprint_id))];
    const blueprints = await findBlueprintsLinkStatus(blueprintIds);
    if (blueprints.length !== blueprintIds.length) throw err('Blueprint could not be found.', 404);
    if (blueprints.some((b) => b.linked_by_steps.length > 0)) {
        throw err('Blueprint is linked elsewhere.', 409);
    }

    const projects = await createProjectsTx(
        items.map(({ blueprint_id, name, start_number }) => ({
            blueprint_id,
            name,
            start_number,
        })),
    );

    await Promise.all([invalidateProject(), ...blueprintIds.map(() => invalidateBlueprint())]);
    return shapeProjectsWithForms(projects);
};

export const updateProject = async (
    id: string,
    { name, doer_mode, doer_ids }: ProjectUpdateBody,
): Promise<{ project: ShapedProject; affectedRepeating: ShapedRepeating[] }> => {
    const existing = await findProjectForUpdateCheck(id);
    if (!existing) throw err('Project could not be found.', 404);

    const previousMode = existing.doer_mode;
    const previousList = existing.doer_list.map((w) => w.doer_id);

    const project = await updateProjectRow(id, {
        name,
        doer_mode,
        doer_list: { deleteMany: {}, create: doer_ids.map((doer_id) => ({ doer_id })) },
    });
    await Promise.all([
        redis.del(REPEATING_LIST_REVISION_KEY, PUBLIC_FORM_PROJECTS_REVISION_KEY, TIMELINE_PROJECT_REVISION_KEY(id)),
        invalidateProject(),
    ]);
    await refreshPublicForms({ projectIds: [id] });
    await syncProjectAccessOnDoerListChange(id, existing.blueprint_id, previousMode, previousList, doer_mode, doer_ids);
    const affectedRepeating = (await findRepeatingByProjectId(id)).map(shapeRepeating);
    const [shaped] = await shapeProjectsWithForms([project]);
    return { project: shaped!, affectedRepeating };
};

export const deleteProject = async (id: string): Promise<RemoveProjectResult | null> => {
    const existing = await findProjectForUpdateCheck(id);
    if (!existing) return null;

    const removedRepeatingIds = (await findRepeatingByProjectId(id)).map((r) => r.id);

    const rows = await prisma.$transaction(async (tx) => {
        const rows = await findProjectFilesForDelete(id, tx);
        const deleted = await deleteProjectRow(id, tx);
        return deleted.count > 0 ? rows : null;
    });
    if (!rows) return null;
    await Promise.all([
        redis.del(REPEATING_LIST_REVISION_KEY, TIMELINE_PROJECT_REVISION_KEY(id), PUBLIC_FORM_PROJECTS_REVISION_KEY),
        invalidateProject(),
    ]);

    const taskFileUrls = rows
        .flatMap((row) => row.tasks.flatMap((t) => (t.attachments as TaskAttachment[] | null) ?? []))
        .filter((a) => a.type !== 'location')
        .map((a) => a.url);
    const formFileUrls = rows.flatMap(({ form_data, tasks }) => [
        ...formAttachmentUrls(form_data),
        ...tasks.flatMap(({ link }) => formAttachmentUrls(link?.form_data)),
    ]);

    const affectedEmployees = await collectAnalyzeEmployeeIds(
        rows.flatMap(({ tasks }) => tasks.map((task) => ({ ...task, chosen_doer_id: task.doer_id }))),
    );
    await Promise.all([
        queueChainlistFileDeletions(id, 'steps', taskFileUrls),
        queueChainlistFileDeletions(id, 'forms', formFileUrls),
        ...affectedEmployees.map(invalidateAnalyze),
    ]);

    const remaining = await countProjectsByBlueprint(existing.blueprint_id);
    await invalidateBlueprint();
    await refreshPublicForms({ projectIds: [id] });
    return {
        blueprint_id: existing.blueprint_id,
        has_projects: remaining > 0,
        removed_repeating_ids: removedRepeatingIds,
        removed_rows: rows.map((row) => ({ id: row.id, project_id: id, blueprint_id: row.blueprint_id })),
    };
};
