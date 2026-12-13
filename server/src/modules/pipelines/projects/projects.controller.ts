import type { PipelineListQuery, PipelineSearchQuery } from 'modules/pipelines/pipelines.validation';
import type { Request, Response } from 'express';
import type { ProjectBlueprintParam } from 'modules/chainlists/chainlists.validation';
import {
    fetchProjects,
    queryProjects,
    createProjects,
    updateProject,
    updateProjectFormSetting,
    deleteProject,
} from './projects.service';
import { listProjectFormSettings } from './formSettings.service';
import { sendSuccess } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import type {
    ProjectParam,
    ProjectCreateBody,
    ProjectUpdateBody,
    ProjectFormSettingUpdateBody,
} from './projects.types';

export const listProjects = async (req: Request, res: Response) => {
    const { page, order } = req.query as unknown as PipelineListQuery;
    const result = await fetchProjects(page, req.isWrite === true, req.user!.id, order);
    return sendSuccess(res).data(result).send();
};

export const searchProjects = async (req: Request, res: Response) => {
    const { q, page, order } = req.query as unknown as PipelineSearchQuery;
    const result = await queryProjects(q, page, order, req.isWrite === true, req.user!.id);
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

export const showProjectFormSettings = async (req: Request, res: Response) => {
    const { project_id } = req.params as unknown as ProjectParam;
    return sendSuccess(res)
        .data(await listProjectFormSettings(project_id))
        .send();
};

export const modifyProjectFormSetting = async (req: Request, res: Response) => {
    const { project_id, blueprint_id } = req.params as unknown as ProjectBlueprintParam;
    const result = await updateProjectFormSetting(
        project_id,
        blueprint_id,
        req.body as ProjectFormSettingUpdateBody,
        req.user!.id,
    );
    return sendSuccess(res).message('Form settings updated.').data(result).send();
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
