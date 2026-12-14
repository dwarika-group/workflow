import { emitFormSettingChange, setProjectFormSetting } from 'modules/pipelines/projects/formSettings.service';
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import http from 'http';
import Module from 'node:module';
import type { PublicFormMessage } from 'core/socket';
import {
    FORM_CHANGE_EVENT,
    getIo,
    getPublicNamespace,
    publicFormRoom,
    setPublicFormResolver,
    setup,
} from 'core/socket';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import {
    PUBLIC_FORM_DEFINITION_KEY,
    PUBLIC_FORM_METADATA_KEY,
    PUBLIC_FORM_PROJECTS_REVISION_KEY,
    TIMELINE_BLUEPRINT_REVISION_KEY,
} from 'modules/chainlists/timeline/timeline.constants';
import {
    addTimelineRow,
    createRowForForm,
    requireAuthenticatedFormEntry,
    broadcastPublicFormUpdate,
    fetchPublicForm,
    refreshPublicForms,
    resolvePublicFormMessage,
} from 'modules/chainlists/chainlists.service';
import { removeTimelineRow } from 'modules/chainlists/timeline/timeline.controller';
import { upsertProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import {
    addBlueprintStep,
    removeBlueprintStep,
    update as updateBlueprint,
    updateForm,
} from 'modules/pipelines/blueprints/blueprints.service';
import { deleteProject, updateProject } from 'modules/pipelines/projects/projects.service';
import { scheduleRepeating } from 'modules/pipelines/repeating/repeating.service';
import { createScope, createBlueprint, createEmployee, createProject, pickEmployees } from '../fixtures';

const PASSWORD = 'Open#25';
const LOCKED_NAMES = {
    project_name: expect.stringMatching(/^Test public form live project /),
    blueprint_name: expect.stringMatching(/^Test public form live /),
};
const LAZY_PROJECTS_SERVICE = 'modules/pipelines/projects/projects.service';
const SOCKET_ID = 'public-form-test-listener';

interface Broadcast {
    room: string;
    message: PublicFormMessage;
}

type ModuleLoader = (request: string, ...rest: unknown[]) => unknown;
const moduleInternals = Module as unknown as { _load: ModuleLoader };
const originalLoad = moduleInternals._load;

const server = http.createServer();
const broadcasts: Broadcast[] = [];
let scope = createScope();

const namespace = () => getPublicNamespace()!;

const listenTo = (projectId: string, blueprintId: string) => {
    const room = publicFormRoom(projectId, blueprintId);
    namespace().adapter.addAll(SOCKET_ID, new Set([room]));
    return room;
};

const lastTo = (room: string) => [...broadcasts].reverse().find((b) => b.room === room)?.message;

const lastForm = (room: string) => {
    const message = [...broadcasts].reverse().find((b) => b.room === room && b.message.kind === 'form')?.message;
    return message?.kind === 'form'
        ? (message.form as typeof message.form & { form: { label: string; type: string }[] })
        : undefined;
};

const connectSocket = () => {
    const handlers = new Map<string, (payload: unknown) => Promise<void>>();
    const socket = {
        id: 'fake-socket',
        connected: true,
        data: {} as Record<string, unknown>,
        on: vi.fn((event: string, handler: (payload: unknown) => Promise<void>) => handlers.set(event, handler)),
        join: vi.fn(),
        leave: vi.fn(),
        emit: vi.fn(),
    };
    (namespace().listeners('connection')[0] as (s: unknown) => void)(socket);
    return { socket, join: (payload: unknown) => handlers.get('join')!(payload) };
};

const settings = (internal: boolean, external: boolean) => ({
    setting_internal_form_enabled: internal,
    setting_external_form_enabled: external,
});

const stepPayload = (doerId: string, extra: Record<string, unknown> = {}) =>
    ({
        type: 'STEP',
        doer_ids: [doerId],
        name: 'Live form test step',
        color: null,
        duration: 30,
        setting_async_mode: false,
        setting_inherit_time: false,
        setting_examine_timetable: false,
        setting_notify_doers: false,
        setting_choose_doer: false,
        setting_file_upload: 'DISABLED',
        setting_remarks: false,
        setting_record_location: false,
        setting_additional_duration: false,
        setting_yes_action: 'CONTINUE_NEXT',
        setting_yes_jump_step_id: null,
        setting_no_action: 'STOP',
        setting_no_jump_step_id: null,
        ...extra,
    }) as never;

const linkPayload = (childId: string, independent: boolean) =>
    ({
        type: 'LINK',
        name: 'Link to the child blueprint',
        color: null,
        link_blueprint_id: childId,
        setting_async_mode: false,
        setting_independent_form: independent,
        formula_data: null,
    }) as never;

const textField = (label: string) => ({ label, type: 'text' as const, min: 1, max: 50, required: true });

const setupProject = async () => {
    const [doer] = await pickEmployees(1);
    const blueprint = await createBlueprint(scope, 'public form live', [{}], doer!.id);
    const project = await createProject(scope, blueprint.id, 'public form live');
    await updateForm(blueprint.id, { form: [textField('Name')] });
    await upsertProjectFormSetting(project.id, blueprint.id, settings(true, true));
    const room = listenTo(project.id, blueprint.id);
    broadcasts.length = 0;
    return { doerId: doer!.id, blueprintId: blueprint.id, stepId: blueprint.steps[0]!.id, projectId: project.id, room };
};

it('invalidates an authenticated form watch when there is no public form listener', async () => {
    const { projectId, blueprintId, room } = await setupProject();
    namespace().adapter.del(SOCKET_ID, room);
    const adapter = getIo()!.sockets.adapter;
    const broadcast = vi.spyOn(adapter, 'broadcast');
    adapter.addAll(SOCKET_ID, new Set([room]));
    try {
        await refreshPublicForms({ projectIds: [projectId] });
        expect(broadcast).toHaveBeenCalledWith(
            expect.objectContaining({ data: [FORM_CHANGE_EVENT, { kind: 'invalidate', projectId, blueprintId }] }),
            expect.objectContaining({ rooms: new Set([room]) }),
        );
        expect(lastTo(room)).toBeUndefined();
    } finally {
        adapter.delAll(SOCKET_ID);
        broadcast.mockRestore();
    }
});

beforeAll(() => {
    setup(server);
    setPublicFormResolver(resolvePublicFormMessage);
    vi.spyOn(namespace().adapter, 'broadcast').mockImplementation(((
        packet: { data: unknown[] },
        opts: { rooms: Set<string> },
    ) => {
        expect(packet.data[0]).toBe(FORM_CHANGE_EVENT);
        broadcasts.push({
            room: [...opts.rooms][0]!,
            message: packet.data[1] as PublicFormMessage,
        });
    }) as never);
    moduleInternals._load = function (this: unknown, request: string, ...rest: unknown[]) {
        if (request === LAZY_PROJECTS_SERVICE) {
            return { invalidateProject: async () => undefined, broadcastProjectUpdate: async () => undefined };
        }
        return originalLoad.call(this, request, ...rest);
    };
});

afterEach(async () => {
    namespace().adapter.delAll(SOCKET_ID);
    broadcasts.length = 0;
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    scope = createScope();
});

afterAll(() => {
    moduleInternals._load = originalLoad;
    vi.restoreAllMocks();
    void server.close();
});

describe('public form room routing', () => {
    it('delivers to the room the page joins, addressed by the concrete blueprint id', async () => {
        const { projectId, blueprintId, room } = await setupProject();

        await broadcastPublicFormUpdate(projectId, blueprintId);

        expect(lastForm(room)).toMatchObject({ blueprint_id: blueprintId, setting_external_form_enabled: true });
        expect(room).toBe(`project:${projectId}:${blueprintId}`);
    });

    it('only reaches rooms of the project that changed', async () => {
        const { projectId, blueprintId } = await setupProject();
        const other = listenTo('cother0000000000000000000', blueprintId);
        broadcasts.length = 0;

        await refreshPublicForms({ projectIds: [projectId] });

        expect(broadcasts.map((b) => b.room)).toEqual([publicFormRoom(projectId, blueprintId)]);
        expect(lastTo(other)).toBeUndefined();
    });

    it('does no work when nobody is listening', async () => {
        const { projectId } = await setupProject();
        namespace().adapter.delAll(SOCKET_ID);
        broadcasts.length = 0;

        await refreshPublicForms({ projectIds: [projectId] });

        expect(broadcasts).toEqual([]);
    });
});

describe('joining a public form', () => {
    it('joins the room and is sent the current form straight away', async () => {
        const { projectId, blueprintId } = await setupProject();
        const { socket, join } = connectSocket();

        await join({ projectId, blueprintId });

        expect(socket.join).toHaveBeenCalledWith(publicFormRoom(projectId, blueprintId));
        expect(socket.emit).toHaveBeenCalledWith(FORM_CHANGE_EVENT, {
            kind: 'form',
            form: expect.objectContaining({ blueprint_id: blueprintId, setting_external_form_enabled: true }),
        });
    });

    it('is told when the form is unavailable instead of getting stale data', async () => {
        const { projectId, blueprintId, stepId } = await setupProject();
        await removeBlueprintStep(stepId);
        const { socket, join } = connectSocket();

        await join({ projectId, blueprintId });

        expect(socket.emit).toHaveBeenCalledWith(FORM_CHANGE_EVENT, { kind: 'gone' });
    });

    it('ignores joins without proper project and blueprint ids', async () => {
        const { projectId, blueprintId } = await setupProject();
        const { socket, join } = connectSocket();

        await join({ projectId });
        await join({ projectId, blueprintId: 'nope' });
        await join({ projectId: 'a:b', blueprintId });
        await join(null);

        expect(socket.join).not.toHaveBeenCalled();
        expect(socket.emit).not.toHaveBeenCalled();
    });
});

describe('what live forms are told', () => {
    it('reports external responses switched off and on', async () => {
        const { projectId, blueprintId, room } = await setupProject();

        await setProjectFormSetting(projectId, blueprintId, settings(true, false));
        expect(lastForm(room)).toMatchObject({ setting_external_form_enabled: false });

        await setProjectFormSetting(projectId, blueprintId, settings(true, true));
        expect(lastForm(room)).toMatchObject({ setting_external_form_enabled: true });
    });

    it('updates an open form as its serial limit is reached, changed, and removed', async () => {
        const { projectId, blueprintId, room } = await setupProject();
        const setSerialLimit = (limit: number | null) =>
            setProjectFormSetting(projectId, blueprintId, { ...settings(true, true), serial_number_limit: limit });

        await setSerialLimit(1);
        expect(lastForm(room)).toMatchObject({ next_serial_number: 1, form: [textField('Name')] });

        await addTimelineRow(projectId, [{ label: 'Name', data: 'First response' }], blueprintId);
        expect(lastForm(room)).toMatchObject({
            next_serial_number: 2,
            form: [],
            response_limit_message: 'Form has reached its serial number limit.',
        });

        await setSerialLimit(2);
        expect(lastForm(room)).toMatchObject({ next_serial_number: 2, form: [textField('Name')] });
        expect(lastForm(room)?.response_limit_message).toBeUndefined();

        await addTimelineRow(projectId, [{ label: 'Name', data: 'Second response' }], blueprintId);
        expect(lastForm(room)).toMatchObject({ next_serial_number: 3, form: [] });

        await setSerialLimit(null);
        expect(lastForm(room)).toMatchObject({ next_serial_number: 3, form: [textField('Name')] });
        expect(lastForm(room)?.response_limit_message).toBeUndefined();
    });

    it('reports form edits, blueprint renames and project renames', async () => {
        const { projectId, blueprintId, room } = await setupProject();

        const initial = await fetchPublicForm(projectId, blueprintId);
        const revision = (await redis.get(TIMELINE_BLUEPRINT_REVISION_KEY))!;
        const formKey = PUBLIC_FORM_DEFINITION_KEY(blueprintId, revision);
        expect(JSON.parse((await redis.get(formKey))!)).toEqual({
            id: formKey,
            data: initial.form,
            created_at: expect.any(String),
            updated_at: expect.any(String),
        });
        const projectRevision = (await redis.get(PUBLIC_FORM_PROJECTS_REVISION_KEY))!;
        const metadata = await redis.get(PUBLIC_FORM_METADATA_KEY(projectId, blueprintId, projectRevision, revision));
        expect(JSON.parse(metadata!).data).toEqual({
            project_name: initial.project_name,
            blueprint_name: initial.blueprint_name,
            blueprint_id: blueprintId,
            isRoot: true,
        });

        const authenticatedBroadcast = vi.spyOn(getIo()!.sockets.adapter, 'broadcast');
        try {
            await updateForm(blueprintId, { form: [textField('Name'), textField('Email')] });
            expect(authenticatedBroadcast).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: [
                        FORM_CHANGE_EVENT,
                        {
                            kind: 'schema',
                            blueprint: expect.objectContaining({
                                id: blueprintId,
                                form: [textField('Name'), textField('Email')],
                            }),
                        },
                    ],
                }),
                expect.anything(),
            );
            expect(authenticatedBroadcast).toHaveBeenCalledTimes(1);
        } finally {
            authenticatedBroadcast.mockRestore();
        }
        expect(await redis.get(TIMELINE_BLUEPRINT_REVISION_KEY)).not.toBe(revision);
        expect(lastForm(room)?.form?.map((f) => f.label)).toEqual(['Name', 'Email']);

        await updateBlueprint(blueprintId, {
            name: 'Test live blueprint renamed',
            description: 'renamed for the test',
        });
        expect(lastForm(room)).toMatchObject({ blueprint_name: 'Test live blueprint renamed' });

        await updateProject(projectId, { name: 'Test live project renamed', doer_mode: 'EVERYONE', doer_ids: [] });
        expect(await redis.get(PUBLIC_FORM_PROJECTS_REVISION_KEY)).not.toBe(projectRevision);
        expect(lastForm(room)).toMatchObject({ project_name: 'Test live project renamed' });
        expect(await fetchPublicForm(projectId, blueprintId)).toMatchObject({
            project_name: 'Test live project renamed',
            blueprint_name: 'Test live blueprint renamed',
        });
    });

    it('reports the serial number moving as rows are submitted, removed and repeated', async () => {
        const { projectId, blueprintId, room } = await setupProject();
        await updateForm(blueprintId, { form: [textField('Name')] });
        await prisma.pipelineProject.update({ where: { id: projectId }, data: { start_number: 1 } });

        const first = await createRowForForm(await requireAuthenticatedFormEntry(projectId, blueprintId, null), [
            { label: 'Name', data: 'one' },
        ]);
        expect(lastForm(room)).toMatchObject({ next_serial_number: 2 });

        const second = await addTimelineRow(projectId, [{ label: 'Name', data: 'two' }], blueprintId);
        expect(lastForm(room)).toMatchObject({ next_serial_number: 3 });

        const end = vi.fn();
        const status = vi.fn(() => ({ end }));
        await removeTimelineRow({ params: { row_id: second.row.id } } as never, { status } as never);
        expect(status).toHaveBeenCalledWith(204);
        expect(end).toHaveBeenCalledOnce();
        expect(lastForm(room)).toMatchObject({ next_serial_number: 2 });
        expect(first.row.serial_number).toBe(1);

        await scheduleRepeating({
            project_id: projectId,
            name: 'Live form repeating',
            frequency: 'DAILY',
            starts_at: new Date(Date.now() - 60000),
        });
        expect(lastForm(room)?.next_serial_number).toBeGreaterThan(2);
    });

    it('reports fields added and removed by step settings, then the form disappearing and returning', async () => {
        const { doerId, blueprintId, stepId, room } = await setupProject();

        const added = await addBlueprintStep(blueprintId, stepPayload(doerId, { setting_additional_duration: true }));
        expect(lastForm(room)?.form?.some((f) => f.type === 'duration')).toBe(true);

        await removeBlueprintStep(added.step.id);
        expect(lastForm(room)?.form?.some((f) => f.type === 'duration')).toBe(false);

        await removeBlueprintStep(stepId);
        expect(lastTo(room)?.kind).toBe('gone');

        await addBlueprintStep(blueprintId, stepPayload(doerId));
        expect(lastTo(room)?.kind).toBe('form');
    });

    it('reports a deleted project as unavailable', async () => {
        const { projectId, room } = await setupProject();

        await deleteProject(projectId);

        expect(lastTo(room)?.kind).toBe('gone');
    });

    it('keeps the parent serial field scoped to an independent link instead of the target’s existing project', async () => {
        const [doer] = await pickEmployees(1);
        const target = await createBlueprint(scope, 'existing standalone form', [{}], doer!.id);
        const standalone = await createProject(scope, target.id, 'existing standalone form');
        await updateForm(target.id, { form: [textField('Name')] as never });
        await setProjectFormSetting(standalone.id, target.id, settings(true, true));
        const host = await createBlueprint(scope, 'new host form', [{}], doer!.id);
        const parent = await createProject(scope, host.id, 'new host form');

        await addBlueprintStep(host.id, linkPayload(target.id, true));
        await setProjectFormSetting(parent.id, target.id, settings(true, true));

        expect((await fetchPublicForm(standalone.id, target.id)).form).toEqual([textField('Name')]);
        expect((await fetchPublicForm(parent.id, target.id)).form).toEqual(
            expect.arrayContaining([expect.objectContaining({ type: 'serial' })]),
        );
        const response = await addTimelineRow(
            standalone.id,
            [{ label: 'Name', data: 'Standalone response' }],
            target.id,
        );
        expect(response.row.serial_number).toBeGreaterThan(0);
    });

    it('follows the form of a linked blueprint as its link is added, switched and removed', async () => {
        const [doer] = await pickEmployees(1);
        const child = await createBlueprint(scope, 'public form child', [{}], doer!.id);
        const parent = await createBlueprint(scope, 'public form parent', [{}], doer!.id);
        const project = await createProject(scope, parent.id, 'public form parent');
        const room = listenTo(project.id, child.id);
        broadcasts.length = 0;

        const link = await addBlueprintStep(parent.id, linkPayload(child.id, true));
        expect(lastForm(room)).toMatchObject({ setting_external_form_enabled: false, form: [] });
        await setProjectFormSetting(project.id, child.id, settings(true, true));
        expect(lastForm(room)?.form?.some((f) => f.type === 'serial')).toBe(true);

        await updateForm(child.id, {
            form: [textField('Item'), { label: 'Serial Number', type: 'serial', required: true }] as never,
        });
        expect(lastForm(room)?.form?.map((f) => f.label)).toContain('Item');

        await removeBlueprintStep(link.step.id);
        expect(lastTo(room)?.kind).toBe('gone');
    });
});

describe('password protected forms', () => {
    const protect = (projectId: string, blueprintId: string, password: string | null) =>
        setProjectFormSetting(projectId, blueprintId, {
            ...settings(true, true),
            setting_password_protect_form: password,
        });

    it('sends the closed status before the password prompt on a join or live update', async () => {
        const { projectId, blueprintId, room } = await setupProject();
        await setProjectFormSetting(projectId, blueprintId, {
            ...settings(true, false),
            setting_password_protect_form: PASSWORD,
        });
        const closed = { setting_external_form_enabled: false, form: [] };
        expect(lastForm(room)).toMatchObject(closed);

        const { socket, join } = connectSocket();
        await join({ projectId, blueprintId });
        expect(socket.emit).toHaveBeenCalledWith(FORM_CHANGE_EVENT, {
            kind: 'form',
            form: expect.objectContaining(closed),
        });
        expect(socket.emit).not.toHaveBeenCalledWith(FORM_CHANGE_EVENT, expect.objectContaining({ kind: 'locked' }));
    });

    it('sends the form only to a join that brings the right password', async () => {
        const { projectId, blueprintId } = await setupProject();
        await upsertProjectFormSetting(projectId, blueprintId, {
            ...settings(true, true),
            setting_password_protect_form: PASSWORD,
        });

        const missing = connectSocket();
        await missing.join({ projectId, blueprintId });
        const wrong = connectSocket();
        await wrong.join({ projectId, blueprintId, password: 'open#25' });
        const right = connectSocket();
        await right.join({ projectId, blueprintId, password: PASSWORD });

        for (const locked of [missing, wrong]) {
            expect(locked.socket.emit).toHaveBeenCalledWith(FORM_CHANGE_EVENT, { kind: 'locked', names: LOCKED_NAMES });
            expect(Object.keys((locked.socket.emit.mock.calls[0]![1] as { names: object }).names).sort()).toEqual([
                'blueprint_name',
                'project_name',
            ]);
            expect(locked.socket.emit).not.toHaveBeenCalledWith(
                FORM_CHANGE_EVENT,
                expect.objectContaining({ kind: 'form' }),
            );
        }
        expect(right.socket.emit).toHaveBeenCalledWith(FORM_CHANGE_EVENT, {
            kind: 'form',
            form: expect.objectContaining({ blueprint_id: blueprintId }),
        });
        expect(right.socket.data.formPassword).toBe(PASSWORD);
    });

    it('delivers live updates per socket while a password is set, and to the whole room once it is removed', async () => {
        const { projectId, blueprintId, room } = await setupProject();
        const holder = { data: { formPassword: PASSWORD }, emit: vi.fn() };
        const stranger = { data: { formPassword: null }, emit: vi.fn() };
        const inSpy = vi
            .spyOn(namespace(), 'in')
            .mockReturnValue({ fetchSockets: async () => [holder, stranger] } as never);
        try {
            await protect(projectId, blueprintId, PASSWORD);

            expect(holder.emit).toHaveBeenCalledWith(FORM_CHANGE_EVENT, {
                kind: 'form',
                form: expect.objectContaining({ blueprint_id: blueprintId }),
            });
            expect(stranger.emit).toHaveBeenCalledWith(FORM_CHANGE_EVENT, { kind: 'locked', names: LOCKED_NAMES });
            expect(stranger.emit).not.toHaveBeenCalledWith(
                FORM_CHANGE_EVENT,
                expect.objectContaining({ kind: 'form' }),
            );
            expect(lastForm(room)).toBeUndefined();

            await protect(projectId, blueprintId, null);
            expect(lastForm(room)).toMatchObject({ blueprint_id: blueprintId });
        } finally {
            inSpy.mockRestore();
        }
    });

    it('never puts the password in the public form payload', async () => {
        const { projectId, blueprintId, room } = await setupProject();
        await protect(projectId, blueprintId, null);

        expect(JSON.stringify(lastForm(room))).not.toContain('password');
        expect(JSON.stringify(await resolvePublicFormMessage({ projectId, blueprintId }))).not.toContain(
            'setting_password_protect_form',
        );
    });

    it('tells only the people who can see the project about a new password', async () => {
        const doer = await createEmployee(scope, 'form password doer');
        await prisma.employeePermission.create({
            data: { employee_id: doer.id, name: 'CHAINLISTS', status: 'READ' },
        });
        const blueprint = await createBlueprint(scope, 'form password blueprint', [{}], doer.id);
        const project = await createProject(scope, blueprint.id, 'form password project');
        const { id: doerId } = doer;
        const { id: blueprintId } = blueprint;
        const { id: projectId } = project;
        const outsider = await createEmployee(scope, 'form password outsider');
        await upsertProjectFormSetting(projectId, blueprintId, {
            ...settings(true, true),
            setting_password_protect_form: PASSWORD,
        });
        const sent: { rooms: string[]; event: string; data: Record<string, unknown> }[] = [];
        const toSpy = vi.spyOn(getIo()!, 'to').mockImplementation(((rooms: string | string[]) => ({
            emit: (event: string, data: Record<string, unknown>) => sent.push({ rooms: [rooms].flat(), event, data }),
        })) as never);
        try {
            await emitFormSettingChange(projectId, blueprintId);
        } finally {
            toSpy.mockRestore();
        }

        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({
            event: 'chainlists:project:form-setting:modify',
            data: {
                project_id: projectId,
                blueprint_id: blueprintId,
                password_required: true,
            },
        });
        expect(sent[0]!.data).not.toHaveProperty('setting_password_protect_form');
        expect(sent[0]!.rooms).toContain(`user:${doerId}`);
        expect(sent[0]!.rooms).not.toContain(`user:${outsider.id}`);
    });
});
