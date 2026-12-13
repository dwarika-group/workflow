import { describe, it, expect, afterEach, vi } from 'vitest';
import { formPassword } from 'middleware/formPassword.middleware';
import { upsertProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import { createScope, createBlueprint, createProject, pickEmployees } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const PASSWORD = 'Open#25';
const NAMES = {
    project_name: expect.stringMatching(/^Test form password gate project /),
    blueprint_name: expect.stringMatching(/^Test form password gate /),
};

const setupForm = async (password: string | null) => {
    const [doer] = await pickEmployees(1);
    const blueprint = await createBlueprint(scope, 'form password gate', [{}], doer!.id);
    const project = await createProject(scope, blueprint.id, 'form password gate');
    await upsertProjectFormSetting(project.id, blueprint.id, {
        setting_internal_form_enabled: true,
        setting_external_form_enabled: true,
        setting_password_protect_form: password,
    });
    return { projectId: project.id, blueprintId: blueprint.id };
};

const runGate = async ({ projectId, blueprintId }: { projectId: string; blueprintId: string }, header?: string) => {
    const next = vi.fn();
    const sent: { status?: number; body?: { message?: string; error?: unknown } } = {};
    const res = {
        status(code: number) {
            sent.status = code;
            return res;
        },
        json(body: { message?: string; error?: unknown }) {
            sent.body = body;
            return res;
        },
    };
    const req = {
        params: { project_id: projectId, blueprint_id: blueprintId },
        method: 'GET',
        originalUrl: '/form/show',
        get: (name: string) => (name.toLowerCase() === 'x-form-password' ? header : undefined),
    };
    await formPassword(req as never, res as never, next);
    return { next, ...sent };
};

describe('form password gate', () => {
    it('lets every request through while the form has no password', async () => {
        const form = await setupForm(null);

        expect((await runGate(form)).next).toHaveBeenCalledOnce();
        expect((await runGate(form, 'anything')).next).toHaveBeenCalledOnce();
    });

    it('asks for the password when the header is missing or empty', async () => {
        const form = await setupForm(PASSWORD);

        for (const header of [undefined, '']) {
            const result = await runGate(form, header);
            expect(result.next).not.toHaveBeenCalled();
            expect(result.status).toBe(401);
            expect(result.body).toMatchObject({
                message: 'Password is required.',
                error: { form_password: 'required', ...NAMES },
            });
        }
    });

    it('rejects a wrong password, including a different letter case', async () => {
        const form = await setupForm(PASSWORD);

        for (const header of ['wrong', 'open#25', `${PASSWORD} `]) {
            const result = await runGate(form, header);
            expect(result.next).not.toHaveBeenCalled();
            expect(result.status).toBe(401);
            expect(result.body).toMatchObject({
                message: 'Password is incorrect.',
                error: { form_password: 'incorrect', ...NAMES },
            });
        }
    });

    it('opens the form with the right password', async () => {
        const form = await setupForm(PASSWORD);

        const result = await runGate(form, PASSWORD);

        expect(result.next).toHaveBeenCalledOnce();
        expect(result.status).toBeUndefined();
    });
});
