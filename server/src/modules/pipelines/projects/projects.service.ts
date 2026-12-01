import { redisRecord } from 'config/redisRecord.config';
import { prisma } from 'config/database.config';
import { REMINDER_CHAINLIST_REVISION } from 'modules/checklists/reminder.constants';
import { redis, scanKeys, jitter, singleFlight, getCacheRevision } from 'config/cache.config';
import { matchesSearch, searchKeywords } from 'util/search.util';
import { EMPTY_PAGE, paginateRows } from 'util/list.util';
import { REDIS_TTL, PROJECT_LIST_KEY, PROJECT_LIST_REVISION_KEY } from './projects.constants';
import { findLinkEdges } from 'modules/pipelines/blueprints/blueprints.model';
import { invalidateBlueprint } from 'modules/pipelines/blueprints/blueprints.service';
import { buildFamilyGraph, findReachableIds } from 'modules/chainlists/timeline/timeline.reachability';
import type { LinkEdge } from 'modules/chainlists/timeline/timeline.reachability';
import {
    PROJECTS_ALL_KEY,
    PUBLIC_FORM_PROJECTS_REVISION_KEY,
    TIMELINE_PROJECT_REVISION_KEY,
    WORKSPACE_INVALIDATE_PATTERN,
    WORKSPACE_TASK_KEY,
} from 'modules/chainlists/timeline/timeline.constants';
import {
    refreshPublicForms,
    setProjectFormSetting,
    emitFormSettingChange,
    syncProjectAccessOnDoerListChange,
} from 'modules/chainlists/chainlists.service';
import { emitToAll } from 'core/emitter';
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
    findTaskIdsByProject,
    updateProjectRow,
} from './projects.model';
import { shapeProject } from './projects.view';
import { deleteAllChainlistFiles, formAttachmentUrls } from 'util/storage.util';
import type { TaskAttachment } from 'modules/chainlists/timeline/timeline.types';

const invalidateWorkspaceCaches = async (blueprintIds: string[]): Promise<void> => {
    const uniqueIds = [...new Set(blueprintIds)];
    if (uniqueIds.length === 0) return;
    const edges = await findLinkEdges();
    const graph = buildFamilyGraph(edges);
    const familyIds = new Set(uniqueIds.flatMap((id) => findReachableIds(graph, id)));
    const keyLists = await Promise.all([...familyIds].map((id) => scanKeys(WORKSPACE_INVALIDATE_PATTERN(id))));
    const keys = keyLists.flat();
    if (keys.length > 0) await redis.del(...keys);
};

export const invalidateProject = () =>
    redis.del(PROJECT_LIST_REVISION_KEY, PROJECTS_ALL_KEY, REMINDER_CHAINLIST_REVISION);

export const broadcastProjectUpdate = async (id: string): Promise<void> => {
    await invalidateProject();
    const [project] = await findProjectsByIds([id]);
    if (project) emitToAll('pipelines:project:modify', { project: shapeProject(project) });
};

export const updateProjectFormSetting = async (
    id: string,
    settings: ProjectFormSettingUpdateBody,
): Promise<ShapedProject> => {
    const { blueprint_id } = await setProjectFormSetting(id, settings);
    const [project] = await findProjectsByIds([id]);
    if (!project) throw err('Project could not be found.', 404);
    const shaped = shapeProject(project);
    emitToAll('pipelines:project:modify', { project: shaped });
    await emitFormSettingChange(id, blueprint_id);
    return shaped;
};

const loadProjects = async (): Promise<ShapedProject[]> => {
    const revision = await getCacheRevision(PROJECT_LIST_REVISION_KEY);
    const key = PROJECT_LIST_KEY(revision);
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as ShapedProject[];

    return singleFlight(key, async () => {
        const projects = (await findProjects({}, 'NEWEST')).map(shapeProject);
        await redisRecord.set(key, projects, jitter(REDIS_TTL));
        return projects;
    });
};

const visibleProjects = async (isWrite: boolean, employeeId: string | null): Promise<ShapedProject[]> => {
    const projects = await loadProjects();
    return isWrite ? projects : projects.filter((project) => project.doer_ids.includes(employeeId!));
};

export const fetchProjects = async (
    page: number = 1,
    isWrite: boolean = true,
    employeeId: string | null = null,
): Promise<ProjectSearchResult> => {
    const { items, pagination } = paginateRows(await visibleProjects(isWrite, employeeId), page, (project) => project);
    return { projects: items, pagination };
};

export const queryProjects = async (
    q: string,
    page: number = 1,
    order: string = 'NEWEST',
    year: number | null = null,
    isWrite: boolean = true,
    employeeId: string | null = null,
): Promise<ProjectSearchResult> => {
    const term = searchKeywords(q);
    if (!term.length) return { projects: [], pagination: EMPTY_PAGE };

    const matched = (await visibleProjects(isWrite, employeeId)).filter(
        (project) =>
            (!year || new Date(project.created_at).getUTCFullYear() === year) &&
            matchesSearch(term, project.name, project.blueprint.name),
    );
    if (order === 'OLDEST') matched.reverse();
    const { items, pagination } = paginateRows(matched, page, (project) => project);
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
    return projects.map(shapeProject);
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
    await Promise.all([redis.del(REPEATING_LIST_REVISION_KEY, PUBLIC_FORM_PROJECTS_REVISION_KEY), invalidateProject()]);
    const taskIds = await findTaskIdsByProject(id);
    await Promise.all([
        invalidateWorkspaceCaches([existing.blueprint_id]),
        taskIds.length > 0 ? redis.del(...taskIds.map((taskId) => WORKSPACE_TASK_KEY(taskId))) : Promise.resolve(),
    ]);
    await refreshPublicForms({ projectIds: [id] });
    await syncProjectAccessOnDoerListChange(id, existing.blueprint_id, previousMode, previousList, doer_mode, doer_ids);
    const affectedRepeating = (await findRepeatingByProjectId(id)).map(shapeRepeating);
    return { project: shapeProject(project), affectedRepeating };
};

export const deleteProject = async (id: string): Promise<RemoveProjectResult> => {
    const existing = await findProjectForUpdateCheck(id);
    if (!existing) throw err('Project could not be found.', 404);

    const removedRepeatingIds = (await findRepeatingByProjectId(id)).map((r) => r.id);

    const rows = await prisma.$transaction(async (tx) => {
        const rows = await findProjectFilesForDelete(id, tx);
        await deleteProjectRow(id, tx);
        return rows;
    });
    await Promise.all([
        redis.del(REPEATING_LIST_REVISION_KEY, TIMELINE_PROJECT_REVISION_KEY(id), PUBLIC_FORM_PROJECTS_REVISION_KEY),
        invalidateProject(),
    ]);

    const taskFileUrls = rows
        .flatMap((row) => row.tasks.flatMap((t) => (t.attachments as TaskAttachment[] | null) ?? []))
        .filter((a) => a.type !== 'location')
        .map((a) => a.url);
    const formFileUrls = rows.flatMap((row) => formAttachmentUrls(row.form_data));

    const taskIds = rows.flatMap((row) => row.tasks.map((t) => t.id));
    const blueprintIds = [...new Set(rows.map((row) => row.blueprint_id))];

    await Promise.all([deleteAllChainlistFiles('task', taskFileUrls), deleteAllChainlistFiles('form', formFileUrls)]);

    const remaining = await countProjectsByBlueprint(existing.blueprint_id);
    await Promise.all([
        invalidateBlueprint(),
        invalidateWorkspaceCaches(blueprintIds),
        taskIds.length > 0 ? redis.del(...taskIds.map((taskId) => WORKSPACE_TASK_KEY(taskId))) : Promise.resolve(),
    ]);
    await refreshPublicForms({ projectIds: [id] });
    return {
        blueprint_id: existing.blueprint_id,
        has_projects: remaining > 0,
        removed_repeating_ids: removedRepeatingIds,
        removed_rows: rows.map((row) => ({ id: row.id, project_id: id, blueprint_id: row.blueprint_id })),
    };
};
