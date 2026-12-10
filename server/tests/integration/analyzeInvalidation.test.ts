import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { removeRow } from 'modules/chainlists/timeline/timeline.service';
import { listDisputes } from 'modules/performance/disputes/disputes.service';
import { analyzeEmployee, invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { fetchProjects, queryProjects, updateProject } from 'modules/pipelines/projects/projects.service';
import { modifyBlueprintStep } from 'modules/pipelines/blueprints/blueprints.service';
import { createScope, pickEmployees, createBlueprint, createProject, createRow } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const range = () => {
    const now = new Date();
    return { from: new Date(now.getTime() - 7 * 86400000), to: now };
};

const baseStepPayload = {
    type: 'STEP' as const,
    color: null,
    duration: 60,
    setting_async_mode: false,
    setting_inherit_time: false,
    setting_examine_timetable: false,
    setting_notify_doers: false,
    setting_choose_doer: false,
    setting_file_upload: 'DISABLED' as const,
    setting_remarks: false,
    setting_record_location: false,
    setting_additional_duration: false,
    setting_independent_form: false,
    formula_data: null,
    setting_yes_action: 'STOP' as const,
    setting_yes_jump_step_id: null,
    setting_no_action: 'STOP' as const,
    setting_no_jump_step_id: null,
};

describe('analyze cache invalidation', () => {
    it('drops cached scores when a project switches the employee to BLACKLIST', async () => {
        const [emp] = await pickEmployees(1);
        const bp = await createBlueprint(scope, 'analyze-doer-mode', [{ yes: 'STOP' }], emp!.id);
        const project = await createProject(scope, bp.id, 'analyze-doer-mode');
        const done = new Date(Date.now() - 3600000);
        await createRow(project.id, bp.id, [bp.steps[0]!.id], () => ({ planned: done, completed: done }));

        await invalidateAnalyze(emp!.id);
        const before = await analyzeEmployee(emp!.id, range());

        await updateProject(project.id, {
            name: `Test analyze blacklist ${Date.now()}`,
            doer_mode: 'BLACKLIST',
            doer_ids: [emp!.id],
        });

        const after = await analyzeEmployee(emp!.id, range());
        expect(after.received.total).toBe(before.received.total - 1);
    });

    it('drops cached scores when the employee is removed from a step doer list', async () => {
        const [emp, other] = await pickEmployees(2);
        const bp = await createBlueprint(scope, 'analyze-step-doer', [{ yes: 'STOP' }], emp!.id);
        const project = await createProject(scope, bp.id, 'analyze-step-doer');
        const done = new Date(Date.now() - 3600000);
        await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: bp.id,
                serial_number: 1,
                form_data: [],
                tasks: {
                    create: [
                        {
                            project_id: project.id,
                            blueprint_id: bp.id,
                            step_id: bp.steps[0]!.id,
                            doer_id: null,
                            planned_at: done,
                            completed_at: done,
                        },
                    ],
                },
            },
        });

        await invalidateAnalyze(emp!.id);
        const before = await analyzeEmployee(emp!.id, range());

        expect((await fetchProjects(1, false, emp!.id)).projects.map(({ id }) => id)).toContain(project.id);

        await modifyBlueprintStep(bp.steps[0]!.id, {
            ...baseStepPayload,
            name: 'Test analyze step doer replacement',
            doer_ids: [other!.id],
        });

        const after = await analyzeEmployee(emp!.id, range());
        expect(after.received.total).toBe(before.received.total - 1);

        expect((await fetchProjects(1, false, emp!.id)).projects.map(({ id }) => id)).not.toContain(project.id);
        const { projects } = await queryProjects('analyze', 1, 'NEWEST', null, false, other!.id);
        expect(projects.map(({ id }) => id)).toContain(project.id);

        await invalidateAnalyze(other!.id);
    });
    it('refreshes Analyze and a live Disputes search after a Timeline row is removed', async () => {
        const [employee] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'removed dispute', [{ yes: 'STOP' }], employee!.id);
        const project = await createProject(scope, blueprint.id, 'removed dispute');
        const planned = new Date(Date.now() - 3_600_000);
        const row = await createRow(project.id, blueprint.id, [blueprint.steps[0]!.id], () => ({ planned }));
        const step = await prisma.pipelineBlueprintStep.findUniqueOrThrow({
            where: { id: blueprint.steps[0]!.id },
            select: { name: true },
        });
        const { from, to } = range();
        const report = () => analyzeEmployee(employee!.id, { from, to });
        const search = () => listDisputes(employee!.id, from, to, 1, 'NEWEST', `"${step.name}"`);
        await invalidateAnalyze(employee!.id);
        const before = await report();
        expect((await search()).disputes.some(({ id }) => id === row.tasks[0]!.id)).toBe(true);

        await removeRow(row.id);

        expect((await report()).received.total).toBe(before.received.total - 1);
        expect((await search()).disputes.some(({ id }) => id === row.tasks[0]!.id)).toBe(false);
    });
});
