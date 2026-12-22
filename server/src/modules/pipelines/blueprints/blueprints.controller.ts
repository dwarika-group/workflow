import { emitProjectChange } from 'modules/pipelines/projects/projects.service';
import type { PipelineNameListQuery, PipelineNameSearchQuery } from 'modules/pipelines/pipelines.validation';
import type { Request, Response } from 'express';
import {
    listBlueprints,
    listBlueprintOptions,
    searchBlueprints,
    createBlueprint,
    update,
    removeBlueprint,
    updateForm,
    shapeAffectedProjects,
    addBlueprintStep,
    modifyBlueprintStep,
    removeBlueprintStep,
    reorderBlueprintSteps,
    importBlueprintFamily,
} from './blueprints.service';
import { sendSuccess } from 'util/response.util';
import { emitChainlistProjectEvent } from 'modules/chainlists/chainlists.socket';
import { findStepById } from './blueprints.model';
import {
    blueprintAudience,
    emitBlueprintEvent,
    emitBlueprintRemoval,
    emitBlueprintSchema,
    emitBlueprintStepChange,
    emitRepeatingChange,
} from '../pipelines.socket';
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

const emitAffectedBlueprints = (affectedBlueprints: ShapedBlueprint[]) =>
    Promise.all(
        affectedBlueprints.map((blueprint) =>
            emitBlueprintEvent(blueprint.id, 'pipelines:blueprint:modify', { blueprint }),
        ),
    );

const emitAffectedForms = (affectedBlueprints: ShapedBlueprint[]) =>
    Promise.all(affectedBlueprints.map(emitBlueprintSchema));

const getStepAudience = async (id: string) => {
    const step = await findStepById(id);
    return step && blueprintAudience(step.blueprint_id);
};

const emitAffectedProjects = (affectedProjects: ShapedProject[] | undefined) =>
    Promise.all((affectedProjects ?? []).map((project) => emitProjectChange('modify', project)));

export const list = async (req: Request, res: Response) => {
    const { page, order } = req.query as unknown as PipelineNameListQuery;
    const result = await listBlueprints(page, order, req.isWrite === true, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const options = async (req: Request, res: Response) => {
    const result = await listBlueprintOptions(req.isWrite === true, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const search = async (req: Request, res: Response) => {
    const { q, page, order } = req.query as unknown as PipelineNameSearchQuery;
    const result = await searchBlueprints(q, page, order, req.isWrite === true, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const create = async (req: Request, res: Response) => {
    const blueprint = await createBlueprint(req.body as CreateBody);
    await emitBlueprintEvent(blueprint.id, 'pipelines:blueprint:create', { blueprint });
    return sendSuccess(res).message('Blueprint created.').data(blueprint).code(201).send();
};

export const importBlueprints = async (req: Request, res: Response) => {
    const blueprints = await importBlueprintFamily(req.body as ImportBody);
    await Promise.all(
        blueprints.map((blueprint) => emitBlueprintEvent(blueprint.id, 'pipelines:blueprint:create', { blueprint })),
    );
    return sendSuccess(res).message('Blueprints imported.').data({ blueprints }).code(201).send();
};

export const modify = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const { blueprint, affectedProjects, affectedRepeating } = await update(id, req.body as UpdateBody);
    await emitBlueprintEvent(blueprint.id, 'pipelines:blueprint:modify', { blueprint });
    await emitAffectedProjects(affectedProjects);
    await Promise.all(affectedRepeating.map((repeating) => emitRepeatingChange('modify', repeating)));
    return sendSuccess(res)
        .message('Blueprint updated.')
        .data({ blueprint, affectedProjects, affectedRepeating })
        .send();
};

export const remove = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const audience = await blueprintAudience(id);
    const result = await removeBlueprint(id);
    if (!result) return res.status(204).end();
    const { affectedBlueprints } = result;
    emitBlueprintRemoval(id, audience);
    await emitAffectedBlueprints(affectedBlueprints);
    return res.status(204).end();
};

export const modifyForm = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const blueprint = await updateForm(id, req.body as FormUpdateBody);
    await emitAffectedProjects(await shapeAffectedProjects(id));
    return sendSuccess(res).message('Form updated.').data(blueprint).send();
};

export const addStep = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const previous = await blueprintAudience(id);
    const { step, tasks, affectedBlueprints, affectedProjects } = await addBlueprintStep(
        id,
        req.body as StepCreateBody,
    );
    await emitBlueprintStepChange(id, 'pipelines:step:create', { blueprint_id: id, step }, previous, tasks);
    await emitAffectedForms(affectedBlueprints);
    await emitAffectedProjects(affectedProjects);
    return sendSuccess(res)
        .message('Step added.')
        .data({ step, tasks, affectedBlueprints, affectedProjects })
        .code(201)
        .send();
};

export const modifyStep = async (req: Request, res: Response) => {
    const { step_id } = req.params as unknown as StepParam;
    const previous = await getStepAudience(step_id);
    const { blueprint_id, step, affectedBlueprints, affectedProjects } = await modifyBlueprintStep(
        step_id,
        req.body as StepCreateBody,
    );
    await emitBlueprintStepChange(blueprint_id, 'pipelines:step:modify', { blueprint_id, step }, previous ?? undefined);
    await emitAffectedForms(affectedBlueprints);
    await emitAffectedProjects(affectedProjects);
    return sendSuccess(res).message('Step updated.').data({ step, affectedBlueprints, affectedProjects }).send();
};

export const removeStep = async (req: Request, res: Response) => {
    const { step_id } = req.params as unknown as StepParam;
    const previous = await getStepAudience(step_id);
    const result = await removeBlueprintStep(step_id);
    if (!result) return res.status(204).end();
    const { blueprint_id, affectedBlueprints, affectedProjects, removedRows } = result;
    await emitBlueprintStepChange(
        blueprint_id,
        'pipelines:step:remove',
        { blueprint_id, id: step_id },
        previous ?? undefined,
    );
    await Promise.all(
        removedRows.map((row) => emitChainlistProjectEvent(row.project_id, 'chainlists:timeline:row:remove', row)),
    );
    await emitAffectedForms(affectedBlueprints);
    await emitAffectedProjects(affectedProjects);
    return res.status(204).end();
};

export const swapSteps = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const { step_a_id, step_b_id, expected_step_ids } = req.body as StepSwapBody;
    const { blueprint_id, steps } = await reorderBlueprintSteps(id, step_a_id, step_b_id, expected_step_ids, 'swap');
    await emitBlueprintEvent(blueprint_id, 'pipelines:step:swap', { blueprint_id, steps });
    return sendSuccess(res).message('Steps swapped.').data({ steps }).send();
};

export const moveStep = async (req: Request, res: Response) => {
    const { blueprint_id: id } = req.params as unknown as BlueprintParam;
    const { step_a_id, step_b_id, expected_step_ids } = req.body as StepMoveBody;
    const { blueprint_id, steps } = await reorderBlueprintSteps(id, step_a_id, step_b_id, expected_step_ids, 'move');
    if (steps.length > 0) await emitBlueprintEvent(blueprint_id, 'pipelines:step:swap', { blueprint_id, steps });
    return sendSuccess(res).message('Step moved.').data({ steps }).send();
};
