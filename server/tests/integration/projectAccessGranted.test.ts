import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { updateProject } from 'modules/pipelines/projects/projects.service';
import { syncProjectAccessOnDoerListChange } from 'modules/chainlists/chainlists.service';
import { upsertProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import { createScope, createBlueprint, createEmployee, createProject } from '../fixtures';

interface Emission {
    userId: string;
    event: string;
    data: { project?: { id: string; form_settings: Record<string, unknown> } };
}

const emissions = vi.hoisted(() => [] as Emission[]);

vi.mock('core/emitter', async (importOriginal) => {
    const actual = await importOriginal<typeof import('core/emitter')>();
    return {
        ...actual,
        emitToUser: (userId: string, event: string, data: Emission['data']) => {
            emissions.push({ userId, event, data });
        },
    };
});

let scope = createScope();
afterEach(async () => {
    emissions.length = 0;
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    scope = createScope();
});

describe('project access granted', () => {
    it('sends the new doer the project together with its saved form settings', async () => {
        const { id: doerId } = await createEmployee(scope, 'access granted');
        await prisma.employeePermission.create({ data: { employee_id: doerId, name: 'CHAINLISTS', status: 'READ' } });
        const blueprint = await createBlueprint(scope, 'access granted', [{}], doerId);
        const project = await createProject(scope, blueprint.id, 'access granted');
        await upsertProjectFormSetting(project.id, blueprint.id, {
            setting_internal_form_enabled: true,
            setting_external_form_enabled: false,
        });

        await syncProjectAccessOnDoerListChange(project.id, blueprint.id, 'WHITELIST', [], 'EVERYONE', []);

        const granted = emissions.filter((e) => e.event === 'chainlists:project:access:granted' && e.userId === doerId);
        expect(granted.map((e) => e.userId)).toEqual([doerId]);
        expect(granted[0]!.data.project).toMatchObject({
            id: project.id,
            form_settings: {
                [blueprint.id]: { setting_internal_form_enabled: true, setting_external_form_enabled: false },
            },
        });
    });

    it('sends an empty settings map when the project has none saved yet', async () => {
        const { id: doerId } = await createEmployee(scope, 'access granted empty');
        await prisma.employeePermission.create({ data: { employee_id: doerId, name: 'CHAINLISTS', status: 'READ' } });
        const blueprint = await createBlueprint(scope, 'access granted empty', [{}], doerId);
        const project = await createProject(scope, blueprint.id, 'access granted empty');

        await syncProjectAccessOnDoerListChange(project.id, blueprint.id, 'WHITELIST', [], 'EVERYONE', []);

        const granted = emissions.find((e) => e.event === 'chainlists:project:access:granted' && e.userId === doerId);
        expect(granted?.data.project?.form_settings).toEqual({});
    });
    it('revokes project access from readers and writers after saving a blacklist', async () => {
        const reader = await createEmployee(scope, 'blacklisted reader');
        const writer = await createEmployee(scope, 'blacklisted writer');
        await prisma.employeePermission.createMany({
            data: [
                { employee_id: reader.id, name: 'CHAINLISTS', status: 'READ' },
                { employee_id: writer.id, name: 'CHAINLISTS', status: 'WRITE' },
            ],
        });
        const blueprint = await createBlueprint(scope, 'blacklist events', [{}], reader.id);
        const project = await createProject(scope, blueprint.id, 'blacklist events');
        await updateProject(project.id, {
            name: 'blacklist events',
            doer_mode: 'BLACKLIST',
            doer_ids: [reader.id, writer.id],
        });
        expect(emissions.filter(({ event }) => event === 'chainlists:project:access:revoked')).toEqual(
            [reader.id, writer.id].map((userId) => ({
                userId,
                event: 'chainlists:project:access:revoked',
                data: { id: project.id },
            })),
        );
    });
});
