import { queryTimelineRows } from 'modules/chainlists/timeline/timeline.service';
import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { fetchWorkspaceTasks, queryWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';
import { updateEmployee } from 'modules/employees/employees.service';
import {
    createBlueprint,
    createEmployee,
    createProject,
    createRow,
    createScope,
    pickEmployees,
    formRecords,
    replaceFormRecords,
} from '../fixtures';
import { PAGINATION_MAX } from 'config/env.config';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

describe('workspace choose-doer candidate authorization', () => {
    it('only shows the candidate to doers of the previous step', async () => {
        const [empA, empB] = await pickEmployees(2);
        const bp = await prisma.pipelineBlueprint.create({
            data: { name: `Test choose-doer auth ${Date.now()}`, description: 'test', form: [] },
            select: { id: true },
        });
        scope.track({ blueprintId: bp.id });
        const step0 = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: bp.id,
                position: 0,
                name: 's0',
                type: 'STEP',
                duration: 60,
                doers: { create: [{ doer_id: empA!.id }] },
            },
            select: { id: true },
        });
        const step1 = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: bp.id,
                position: 1,
                name: 's1',
                type: 'STEP',
                duration: 60,
                settings: {
                    create: stepSettingCreates({
                        setting_choose_doer: true,
                        setting_yes_action: 'STOP',
                        setting_no_action: 'STOP',
                    }),
                },
            },
            select: { id: true },
        });
        const project = await prisma.pipelineProject.create({
            data: { blueprint_id: bp.id, name: `Test choose-doer proj ${Date.now()}` },
            select: { id: true },
        });
        scope.track({ projectId: project.id });
        const now = new Date();
        await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: bp.id,
                serial_number: 1,
                tasks: {
                    create: [
                        {
                            project_id: project.id,
                            blueprint_id: bp.id,
                            step_id: step0.id,
                            planned_at: now,
                            completed_at: now,
                        },
                        { project_id: project.id, blueprint_id: bp.id, step_id: step1.id, planned_at: null },
                    ],
                },
            },
        });

        const forDoer = await fetchWorkspaceTasks(empA!.id);
        expect(forDoer.tasks.some((t) => t.step_id === step1.id)).toBe(true);

        const forNonDoer = await fetchWorkspaceTasks(empB!.id);
        expect(forNonDoer.tasks.some((t) => t.step_id === step1.id)).toBe(false);
    });
});

it('matches assigned doer names and designations and refreshes results when a designation changes', async () => {
    const reader = await createEmployee(scope, 'Workspace reader');
    const colleague = await createEmployee(scope, 'Workspace locksmith');
    await updateEmployee(colleague.id, { designation: 'Access Coordinator' }, false);

    const { id: blueprintId, steps } = await createBlueprint(
        scope,
        'doer terms',
        [{ doerIds: [reader.id, colleague.id] }],
        reader.id,
    );
    const project = await createProject(scope, blueprintId, 'doer terms');
    const shared = await createRow(project.id, blueprintId, [steps[0]!.id], () => ({ planned: new Date() }));
    const assigned = await createRow(project.id, blueprintId, [steps[0]!.id], () => ({ planned: new Date() }));
    await prisma.chainlistRowTask.updateMany({ where: { row_id: assigned.id }, data: { doer_id: reader.id } });

    const searchRows = async (term: string) =>
        (await queryWorkspaceTasks(term, reader.id)).tasks.map(({ row_id }) => row_id);

    expect(await searchRows('locksmith coordinator')).toEqual([shared.id]);
    expect(await searchRows('workspace reader')).toEqual(expect.arrayContaining([shared.id, assigned.id]));
    await updateEmployee(colleague.id, { designation: 'Security Technician' }, false);
    expect(await searchRows('coordinator')).toEqual([]);
    expect(await searchRows('technician missing')).toEqual([shared.id]);
});

it('loads all assigned blueprints and paginates shared phrase and date searches', async () => {
    const employee = await createEmployee(scope, 'Search multi-workspace');
    const unrelated = await createEmployee(scope, 'Search unrelated');
    const addEntries = async (name: string, doer_id: string, count: number, day = new Date('2026-11-04T08:00:00Z')) => {
        const blueprint = await createBlueprint(scope, name, [{ doerIds: [doer_id] }], doer_id);
        const project = await createProject(scope, blueprint.id, name);
        const rows = await Promise.all(
            Array.from({ length: count }, (_, serial) =>
                prisma.chainlistRow.create({
                    data: {
                        project_id: project.id,
                        blueprint_id: blueprint.id,
                        serial_number: serial + 1,
                        created_at: day,
                        records: formRecords([{ label: 'Shift', data: 'night shift', type: 'text' }]),
                    },
                }),
            ),
        );
        await prisma.chainlistRowTask.createMany({
            data: rows.map((row) => ({
                row_id: row.id,
                project_id: project.id,
                blueprint_id: blueprint.id,
                step_id: blueprint.steps[0]!.id,
                planned_at: day,
                doer_id,
            })),
        });
        return { project, blueprint };
    };

    const first = await addEntries('Workspace first', employee.id, PAGINATION_MAX + 1);
    const second = await addEntries('Workspace second', employee.id, 1, new Date('2026-11-05T08:00:00Z'));
    await addEntries('Workspace excluded', unrelated.id, 1);
    const list = await fetchWorkspaceTasks(employee.id, 1, 'OLDEST');
    const more = await fetchWorkspaceTasks(employee.id, 2, 'OLDEST');
    expect(list.pagination.has_next).toBe(true);
    expect(list.tasks).toHaveLength(PAGINATION_MAX);
    expect(new Set([...list.tasks, ...more.tasks].map(({ blueprint_id }) => blueprint_id))).toEqual(
        new Set([first.blueprint.id, second.blueprint.id]),
    );
    const query = '"night shift" 2026 Engineering';
    expect(list.tasks[0]?.blueprint_id).toBe(first.blueprint.id);
    expect((await fetchWorkspaceTasks(employee.id, 1, 'NEWEST')).tasks[0]?.blueprint_id).toBe(second.blueprint.id);
    expect((await queryWorkspaceTasks(query, employee.id, 1, 'OLDEST')).tasks[0]?.blueprint_id).toBe(
        first.blueprint.id,
    );
    expect((await queryWorkspaceTasks(query, employee.id, 1, 'NEWEST')).tasks[0]?.blueprint_id).toBe(
        second.blueprint.id,
    );
    expect((await queryWorkspaceTasks(query, employee.id, 2)).tasks).toHaveLength(2);
    expect((await queryWorkspaceTasks('"shift night" missing', employee.id)).tasks).toEqual([]);
    const timeline = await queryTimelineRows(first.project.id, query, first.blueprint.id, 2);
    expect(timeline.blueprints[0]?.rows).toHaveLength(1);
    expect(timeline.blueprints[0]?.rows[0]?.points[0]).toMatchObject({ chosen_doer_id: employee.id });
});

it('searches completed assignments by form answers, completion date and employee details', async () => {
    const employee = await createEmployee(scope, 'Workspace cartographer');
    const unrelated = await createEmployee(scope, 'Workspace outsider');
    await updateEmployee(employee.id, { designation: 'Site Planner' }, false);
    const { id: blueprintId, steps } = await createBlueprint(scope, 'Finishing workspace', [{}], employee.id);
    const { id: projectId } = await createProject(scope, blueprintId, 'Dockyard project');
    const row = await createRow(projectId, blueprintId, [steps[0]!.id], () => ({
        planned: new Date('2031-05-02T08:00:00Z'),
        completed: new Date('2031-11-05T08:00:00Z'),
    }));
    await prisma.chainlistRow.update({
        where: { id: row.id },
        data: {
            created_at: new Date('2031-05-02T08:00:00Z'),
            records: replaceFormRecords([{ label: 'Route', type: 'text', data: 'north depot' }]),
        },
    });

    const query =
        '"north depot" november wednesday 5 11 2031 finishing dockyard cartographer "site planner" engineering';
    expect((await fetchWorkspaceTasks(employee.id)).tasks).toEqual([]);
    expect((await queryWorkspaceTasks(query, employee.id)).tasks).toEqual([
        expect.objectContaining({ row_id: row.id, completed_at: '2031-11-05T08:00:00.000Z' }),
    ]);
    expect((await queryWorkspaceTasks(query, unrelated.id)).tasks).toEqual([]);
});
