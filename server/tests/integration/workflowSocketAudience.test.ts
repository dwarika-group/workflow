import type { AddStepTaskItem } from 'modules/pipelines/blueprints/blueprints.types';
import { afterEach, expect, it, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { emitChecklistEvent } from 'modules/checklists/checklists.socket';
import { chainlistProjectRecipients } from 'modules/chainlists/chainlists.socket';
import { emitBlueprintStepChange, emitBlueprintSchema } from 'modules/pipelines/pipelines.socket';
import { findBlueprintsByIds } from 'modules/pipelines/blueprints/blueprints.model';
import { shapeBlueprint } from 'modules/pipelines/blueprints/blueprints.view';
import { createBlueprint, createEmployee, createProject, createScope } from '../fixtures';

const sent = vi.hoisted(() => ({
    users: vi.fn(),
    user: vi.fn(),
}));
vi.mock('core/emitter', async (original) => ({
    ...(await original<typeof import('core/emitter')>()),
    emitToUsers: sent.users,
    emitToUser: sent.user,
}));

let scope = createScope();
afterEach(async () => {
    vi.clearAllMocks();
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    scope = createScope();
});

it('shares a checklist change only with the permitted doer and delegated assigner', async () => {
    const [assigner, doer] = await Promise.all([
        createEmployee(scope, 'socket checklist assigner'),
        createEmployee(scope, 'socket checklist doer'),
    ]);
    await prisma.employeePermission.createMany({
        data: [
            { employee_id: assigner.id, name: 'CHECKLISTS', status: 'READ' },
            { employee_id: doer.id, name: 'CHECKLISTS', status: 'READ' },
        ],
    });
    const payload = { id: 'task', remarks: 'Updated' };
    await emitChecklistEvent(assigner.id, doer.id, 'checklists:remarks', payload);
    expect(sent.users).toHaveBeenCalledWith([doer.id], 'checklists:remarks', payload);
    await prisma.employeePermission.updateMany({
        where: { employee_id: assigner.id, name: 'CHECKLISTS' },
        data: { status: 'WRITE' },
    });
    await emitChecklistEvent(assigner.id, doer.id, 'checklists:remarks', payload);
    expect(sent.users.mock.lastCall?.[0]).toEqual(expect.arrayContaining([assigner.id, doer.id]));
});

it('limits schemas to authorized blueprint and project users and sends each step task only to its project', async () => {
    const [pipeline, doer, blocked, outsider] = await Promise.all(
        ['pipeline writer', 'doer', 'blocked', 'outsider'].map((name) => createEmployee(scope, `socket ${name}`)),
    );
    await prisma.employeePermission.createMany({
        data: [
            { employee_id: pipeline!.id, name: 'PIPELINES', status: 'WRITE' },
            { employee_id: doer!.id, name: 'CHAINLISTS', status: 'READ' },
            { employee_id: blocked!.id, name: 'CHAINLISTS', status: 'WRITE' },
            { employee_id: outsider!.id, name: 'PIPELINES', status: 'READ' },
        ],
    });
    const blueprint = await createBlueprint(scope, 'Socket blueprint', [{}], doer!.id);
    const project = await createProject(scope, blueprint.id, 'Socket project');
    await prisma.pipelineProject.update({
        where: { id: project.id },
        data: { doer_mode: 'WHITELIST', doer_list: { create: { doer_id: doer!.id } } },
    });

    expect(await chainlistProjectRecipients(project.id)).toEqual([doer!.id]);
    const [stored] = await findBlueprintsByIds([blueprint.id]);
    await emitBlueprintSchema(shapeBlueprint(stored!));
    const schemaAudience = sent.users.mock.lastCall?.[0] as string[];
    expect(schemaAudience).toEqual(expect.arrayContaining([pipeline!.id, doer!.id]));
    expect(schemaAudience).not.toContain(blocked!.id);
    expect(schemaAudience).not.toContain(outsider!.id);

    const task = { id: 'task', project_id: project.id } as AddStepTaskItem;
    await emitBlueprintStepChange(blueprint.id, 'pipelines:step:create', { blueprint_id: blueprint.id }, undefined, [
        task,
    ]);
    expect(sent.user).toHaveBeenCalledWith(doer!.id, 'pipelines:step:create', {
        blueprint_id: blueprint.id,
        tasks: [task],
    });
    const stepAudience = sent.users.mock.lastCall?.[0] as string[];
    expect(stepAudience).toContain(pipeline!.id);
    expect(stepAudience).not.toContain(blocked!.id);
    expect(stepAudience).not.toContain(outsider!.id);
    expect(sent.users.mock.lastCall?.[2]).toMatchObject({ tasks: [] });
});
