import { FORM_CHANGE_EVENT } from 'core/socket';
import type { PipelineListQuery, PipelineSearchQuery } from 'modules/pipelines/pipelines.validation';
import type { Request, Response } from 'express';
import {
    listBlueprints,
    listBlueprintOptions,
    searchBlueprints,
    createBlueprint,
    update,
    removeBlueprint,
    updateForm,
    addBlueprintStep,
    modifyBlueprintStep,
    removeBlueprintStep,
    swapBlueprintSteps,
    moveBlueprintStep,
    importBlueprintFamily,
} from './blueprints.service';
import { sendSuccess } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import type {
    BlueprintParam,
    StepParam,
    CreateBody,
    UpdateBody,
    FormUpdateBody,
    StepCreateBody,
    StepSwapBody,
    StepMoveBody,
    ShapedBlueprint,
    ImportBody,
} from './blueprints.types';
import type { ShapedProject } from 'modules/pipelines/projects/projects.types';

const emitAffectedBlueprints = (affectedBlueprints: ShapedBlueprint[] | undefined) => {
    (affectedBlueprints ?? []).forEach((blueprint) => emitToAll('pipelines:blueprint:modify', { blueprint }));
};

const emitAffectedForms = (affectedBlueprints: ShapedBlueprint[]) => {
    affectedBlueprints.forEach((blueprint) => emitToAll(FORM_CHANGE_EVENT, { kind: 'schema', blueprint }));
};

const emitAffectedProjects = (affectedProjects: ShapedProject[] | undefined) => {
    (affectedProjects ?? []).forEach((project) => emitToAll('pipelines:project:modify', { project }));
};

export const list = async (req: Request, res: Response) => {
    const { page, order } = req.query as unknown as PipelineListQuery;
    const result = await listBlueprints(page, order, req.isWrite === true, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const options = async (req: Request, res: Response) => {
    const result = await listBlueprintOptions(req.isWrite === true, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const search = async (req: Request, res: Response) => {
    const { q, page, order } = req.query as unknown as PipelineSearchQuery;
    const result = await searchBlueprints(q, page, order, req.isWrite === true, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const create = async (req: Request, res: Response) => {
    const blueprint = await createBlueprint(req.body as CreateBody);
    emitToAll('pipelines:blueprint:create', { blueprint });
    return sendSuccess(res).message('Blueprint created.').data(blueprint).code(201).send();
};

export const importBlueprints = async (req: Request, res: Response) => {
    const blueprints = await importBlueprintFamily(req.body as ImportBody);
    blueprints.forEach((blueprint) => emitToAll('pipelines:blueprint:create', { blueprint }));
    return sendSuccess(res).message('Blueprints imported.').data({ blueprints }).code(201).send();
};

export const modify = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const { blueprint, affectedProjects, affectedRepeating } = await update(id, req.body as UpdateBody);
    emitToAll('pipelines:blueprint:modify', { blueprint });
    emitAffectedProjects(affectedProjects);
    affectedRepeating.forEach((repeating) => emitToAll('pipelines:repeating:modify', { repeating }));
    return sendSuccess(res)
        .message('Blueprint updated.')
        .data({ blueprint, affectedProjects, affectedRepeating })
        .send();
};

export const remove = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const { affectedBlueprints } = await removeBlueprint(id);
    emitToAll('pipelines:blueprint:remove', { id });
    emitAffectedBlueprints(affectedBlueprints);
    return sendSuccess(res).message('Blueprint removed.').data({ affectedBlueprints }).send();
};

export const modifyForm = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const blueprint = await updateForm(id, req.body as FormUpdateBody);
    return sendSuccess(res).message('Form updated.').data(blueprint).send();
};

export const addStep = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const { step, tasks, affectedBlueprints, affectedProjects } = await addBlueprintStep(
        id,
        req.body as StepCreateBody,
    );
    emitToAll('pipelines:step:create', { blueprint_id: id, step, tasks });
    emitAffectedForms(affectedBlueprints);
    emitAffectedProjects(affectedProjects);
    return sendSuccess(res)
        .message('Step added.')
        .data({ step, tasks, affectedBlueprints, affectedProjects })
        .code(201)
        .send();
};

export const modifyStep = async (req: Request, res: Response) => {
    const { step_id } = req.params as unknown as StepParam;
    const { blueprint_id, step, affectedBlueprints, affectedProjects } = await modifyBlueprintStep(
        step_id,
        req.body as StepCreateBody,
    );
    emitToAll('pipelines:step:modify', { blueprint_id, step });
    emitAffectedForms(affectedBlueprints);
    emitAffectedProjects(affectedProjects);
    return sendSuccess(res).message('Step updated.').data({ step, affectedBlueprints, affectedProjects }).send();
};

export const removeStep = async (req: Request, res: Response) => {
    const { step_id } = req.params as unknown as StepParam;
    const { blueprint_id, affectedBlueprints, affectedProjects, removedRows } = await removeBlueprintStep(step_id);
    emitToAll('pipelines:step:remove', { blueprint_id, id: step_id });
    for (const row of removedRows) emitToAll('chainlists:timeline:row:remove', row);
    emitAffectedForms(affectedBlueprints);
    emitAffectedProjects(affectedProjects);
    return sendSuccess(res).message('Step removed.').data({ affectedBlueprints, affectedProjects, removedRows }).send();
};

export const swapSteps = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const { step_a_id, step_b_id } = req.body as StepSwapBody;
    const { blueprint_id, steps } = await swapBlueprintSteps(id, step_a_id, step_b_id);
    emitToAll('pipelines:step:swap', { blueprint_id, steps });
    return sendSuccess(res).message('Steps swapped.').data({ steps }).send();
};

export const moveStep = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const { step_a_id, step_b_id } = req.body as StepMoveBody;
    const { blueprint_id, steps } = await moveBlueprintStep(id, step_a_id, step_b_id);
    if (steps.length > 0) emitToAll('pipelines:step:swap', { blueprint_id, steps });
    return sendSuccess(res).message('Step moved.').data({ steps }).send();
};
