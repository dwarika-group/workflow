import { describe, it, expect, afterAll } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { formRecordCreates } from 'util/formRecord.util';
import { findTimelineSearchRows } from 'modules/chainlists/timeline/timeline.search';
import { findWorkspaceSearchIds } from 'modules/chainlists/workspace/workspace.search';
import {
    findBlueprintSearchIds,
    findFormCardSearchIds,
    findProjectSearchIds,
} from 'modules/pipelines/pipelines.search';
import { createScope, pickEmployees } from '../fixtures';

const scope = createScope();

afterAll(() => scope.cleanup());

const setup = async () => {
    const [doer] = await pickEmployees(1);
    const child = await prisma.pipelineBlueprint.create({
        data: {
            name: 'SQL search child blueprint',
            description: 'child',
            form: [{ label: 'Grade', type: 'options', options: ['Alpha', 'Bravo'] }],
            steps: {
                create: [
                    {
                        position: 0,
                        name: 'SQL search child step',
                        duration: 1500,
                        settings: { create: stepSettingCreates({}) },
                    },
                ],
            },
        },
    });
    scope.track({ blueprintId: child.id });
    const parent = await prisma.pipelineBlueprint.create({
        data: {
            name: 'SQL search parent blueprint',
            description: 'parent',
            form: [],
            steps: {
                create: [
                    {
                        position: 0,
                        name: 'SQL search collect step',
                        duration: 90,
                        doers: { create: [{ doer_id: doer!.id }] },
                        settings: {
                            create: stepSettingCreates({ setting_form_submit: true, setting_file_upload: 'BLOCK_YES' }),
                        },
                        records: {
                            create: [{ name: 'Damage report', data: 'https://x/form/c1/c2', type: 'FORM_LINK' }],
                        },
                    },
                    {
                        position: 1,
                        name: 'SQL search link step',
                        duration: 0,
                        type: 'LINK',
                        link_blueprint_id: child.id,
                        settings: { create: stepSettingCreates({ setting_independent_form: true }) },
                    },
                ],
            },
        },
        include: { steps: { orderBy: { position: 'asc' } } },
    });
    scope.track({ blueprintId: parent.id });
    const project = await prisma.pipelineProject.create({
        data: { blueprint_id: parent.id, name: 'SQL search warehouse' },
    });
    scope.track({ projectId: project.id });
    const row = await prisma.chainlistRow.create({
        data: {
            project_id: project.id,
            blueprint_id: parent.id,
            serial_number: 41,
            created_at: new Date('2026-03-04T05:30:00Z'),
            records: formRecordCreates([
                { type: 'text', label: 'Customer', data: 'Acme Traders' },
                { type: 'duration', label: 'Wait', data: '150' },
                { type: 'photos', label: 'Pictures', data: [{ name: 'hidden-photo.jpg' }] },
            ]),
            tasks: {
                create: [
                    {
                        project_id: project.id,
                        blueprint_id: parent.id,
                        step_id: parent.steps[0]!.id,
                        planned_at: new Date('2026-01-05T04:15:00Z'),
                    },
                    {
                        project_id: project.id,
                        blueprint_id: parent.id,
                        step_id: parent.steps[1]!.id,
                        link: { create: { serial_number: 300 } },
                    },
                ],
            },
        },
        include: { tasks: { orderBy: { step: { position: 'asc' } } } },
    });
    return { doer: doer!, child, parent, project, row };
};

describe('chainlist SQL search', () => {
    it('matches timeline rows on stored answers, dates, serials, steps and people', async () => {
        const { doer, parent, project, row } = await setup();
        const find = async (term: string) =>
            (await findTimelineSearchRows(project.id, [parent.id], [term], 'NEWEST')).map(({ id }) => id);

        for (const term of [
            'acme',
            'customer',
            '2 hours 30 minutes',
            '#41',
            '41',
            '#300',
            'wednesday march 4 2026',
            'mon jan 5, 2026',
            '04/03/2026',
            '2026-01-05',
            '09:45',
            'damage report',
            'step 2',
            'sync',
            'system',
            '1 hour 30 minutes',
            doer.name.toLowerCase(),
        ]) {
            expect(await find(term), term).toEqual([row.id]);
        }
        for (const term of ['hidden-photo', 'pictures', '#4', 'completed', 'skipped', 'zzz']) {
            expect(await find(term), term).toEqual([]);
        }
    });

    it('offers Yes in the workspace only when the upload rule allows it', async () => {
        const { row } = await setup();
        const taskId = row.tasks[0]!.id;
        expect([...(await findWorkspaceSearchIds([taskId], [], ['yes']))]).toEqual([]);
        expect([...(await findWorkspaceSearchIds([taskId], [], ['no']))]).toEqual([taskId]);
        expect([...(await findWorkspaceSearchIds([taskId], [taskId], ['doer']))]).toEqual([taskId]);
        await prisma.chainlistRowTaskAttachment.create({ data: { task_id: taskId, data: 'a.jpg', type: 'PHOTO' } });
        expect([...(await findWorkspaceSearchIds([taskId], [], ['yes']))]).toEqual([taskId]);
    });

    it('matches pipeline rows on families, parents and form fields', async () => {
        const { child, parent, project } = await setup();
        expect([...(await findBlueprintSearchIds([child.id, parent.id], ['1 parent']))]).toEqual([child.id]);
        expect([...(await findBlueprintSearchIds([child.id, parent.id], ['1 day 1 hour']))]).toEqual([child.id]);
        expect([...(await findProjectSearchIds([project.id], ['sql search child blueprint']))]).toEqual([project.id]);
        const card = { project_id: project.id, blueprint: { id: child.id } };
        expect([...(await findFormCardSearchIds([card], ['bravo']))]).toEqual([`${project.id}:${child.id}`]);
        expect([...(await findFormCardSearchIds([card], ['closed']))]).toEqual([`${project.id}:${child.id}`]);
        expect([...(await findFormCardSearchIds([card], ['accepting']))]).toEqual([]);
    });
});
