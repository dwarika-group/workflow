import { describe, it, expect, afterEach, vi } from 'vitest';
import { syncProjectAccessOnDoerListChange } from 'modules/chainlists/chainlists.service';
import { upsertProjectFormSetting } from 'modules/chainlists/timeline/timeline.model';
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
    await scope.cleanup();
    scope = createScope();
});

describe('project access granted', () => {
    it('sends the new doer the project together with its saved form settings', async () => {
        const { id: doerId } = await createEmployee(scope, 'access granted');
        const blueprint = await createBlueprint(scope, 'access granted', [{}], doerId);
        const project = await createProject(scope, blueprint.id, 'access granted');
        await upsertProjectFormSetting(project.id, blueprint.id, {
            setting_internal_form_enabled: true,
            setting_external_form_enabled: false,
        });

        await syncProjectAccessOnDoerListChange(project.id, blueprint.id, 'WHITELIST', [], 'EVERYONE', []);

        const granted = emissions.filter((e) => e.event === 'chainlists:project:access:granted');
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
        const blueprint = await createBlueprint(scope, 'access granted empty', [{}], doerId);
        const project = await createProject(scope, blueprint.id, 'access granted empty');

        await syncProjectAccessOnDoerListChange(project.id, blueprint.id, 'WHITELIST', [], 'EVERYONE', []);

        const granted = emissions.find((e) => e.event === 'chainlists:project:access:granted');
        expect(granted?.data.project?.form_settings).toEqual({});
    });
});
