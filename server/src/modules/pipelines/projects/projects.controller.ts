import type { PipelineListQuery, PipelineSearchQuery } from 'modules/pipelines/pipelines.validation';
import type { Request, Response } from 'express';
import type { ProjectBlueprintParam } from 'modules/chainlists/chainlists.validation';
import {
    fetchProjects,
    queryProjects,
    createProjects,
    updateProject,
    emitProjectChange,
    updateProjectFormSetting,
    deleteProject,
} from './projects.service';
import { sendSuccess } from 'util/response.util';
import { emitToUsers } from 'core/emitter';
import { chainlistProjectRecipients } from 'modules/chainlists/chainlists.socket';
import { emitRepeatingChange, pipelineRecipients } from '../pipelines.socket';
import { findProjectsByIds } from './projects.model';
import { shapeProject } from './projects.view';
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
    await Promise.all(projects.map((project) => emitProjectChange('create', project)));
    return sendSuccess(res)
        .message(projects.length === 1 ? 'Project created.' : 'Projects created.')
        .data({ projects })
        .code(201)
        .send();
};

export const modifyProject = async (req: Request, res: Response) => {
    const { project_id: id } = req.params as unknown as ProjectParam;
    const { project, affectedRepeating } = await updateProject(id, req.body as ProjectUpdateBody);
    await emitProjectChange('modify', project);
    await Promise.all(affectedRepeating.map((repeating) => emitRepeatingChange('modify', repeating)));
    return sendSuccess(res).message('Project updated.').data({ project, affectedRepeating }).send();
};

export const modifyProjectFormSetting = async (req: Request, res: Response) => {
    const { project_id, blueprint_id } = req.params as unknown as ProjectBlueprintParam;
    const result = await updateProjectFormSetting(project_id, blueprint_id, req.body as ProjectFormSettingUpdateBody);
    return sendSuccess(res).message('Form settings updated.').data(result).send();
};

export const removeProject = async (req: Request, res: Response) => {
    const { project_id: id } = req.params as unknown as ProjectParam;
    const [[project], chainlists] = await Promise.all([findProjectsByIds([id]), chainlistProjectRecipients(id)]);
    const pipeline = project ? await pipelineRecipients(shapeProject(project).doer_ids) : [];
    const { blueprint_id, has_projects, removed_repeating_ids } = await deleteProject(id);
    emitToUsers(pipeline, 'pipelines:project:remove', { id, blueprint_id, has_projects });
    emitToUsers(chainlists, 'chainlists:project:remove', { id });
    for (const repeatingId of removed_repeating_ids) {
        emitToUsers(pipeline, 'pipelines:repeating:discontinue', { id: repeatingId });
    }
    return sendSuccess(res)
        .message('Project removed.')
        .data({ blueprint_id, has_projects, removed_repeating_ids })
        .send();
};
