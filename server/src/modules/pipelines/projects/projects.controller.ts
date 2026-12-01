import type { Request, Response } from 'express';
import {
    fetchProjects,
    queryProjects,
    createProjects,
    updateProject,
    updateProjectFormSetting,
    deleteProject,
} from './projects.service';
import { sendSuccess } from 'util/response.util';
import { parsePage } from 'util/list.util';
import { emitToAll } from 'core/emitter';
import type {
    ProjectParam,
    SearchQuery,
    ProjectCreateBody,
    ProjectUpdateBody,
    ProjectFormSettingUpdateBody,
} from './projects.types';

export const listProjects = async (req: Request, res: Response) => {
    const page = parsePage(req.query.page);
    const result = await fetchProjects(page, req.isWrite, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const searchProjects = async (req: Request, res: Response) => {
    const { q, page, order, year } = req.query as unknown as SearchQuery;
    const result = await queryProjects(q, page, order, year ?? null, req.isWrite, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const createProject = async (req: Request, res: Response) => {
    const projects = await createProjects(req.body as ProjectCreateBody);
    projects.forEach((project) => emitToAll('pipelines:project:create', { project }));
    return sendSuccess(res)
        .message(projects.length === 1 ? 'Project created.' : 'Projects created.')
        .data({ projects })
        .code(201)
        .send();
};

export const modifyProject = async (req: Request, res: Response) => {
    const { project_id: id } = req.params as unknown as ProjectParam;
    const { project, affectedRepeating } = await updateProject(id, req.body as ProjectUpdateBody);
    emitToAll('pipelines:project:modify', { project });
    affectedRepeating.forEach((repeating) => emitToAll('pipelines:repeating:modify', { repeating }));
    return sendSuccess(res).message('Project updated.').data({ project, affectedRepeating }).send();
};

export const modifyProjectFormSetting = async (req: Request, res: Response) => {
    const { project_id: id } = req.params as unknown as ProjectParam;
    const project = await updateProjectFormSetting(id, req.body as ProjectFormSettingUpdateBody);
    return sendSuccess(res).message('Form settings updated.').data(project).send();
};

export const removeProject = async (req: Request, res: Response) => {
    const { project_id: id } = req.params as unknown as ProjectParam;
    const { blueprint_id, has_projects, removed_repeating_ids, removed_rows } = await deleteProject(id);
    emitToAll('pipelines:project:remove', { id, blueprint_id, has_projects });
    removed_repeating_ids.forEach((repeatingId) => emitToAll('pipelines:repeating:discontinue', { id: repeatingId }));
    removed_rows.forEach((row) => emitToAll('chainlists:timeline:row:remove', row));
    return sendSuccess(res)
        .message('Project removed.')
        .data({ blueprint_id, has_projects, removed_repeating_ids })
        .send();
};
