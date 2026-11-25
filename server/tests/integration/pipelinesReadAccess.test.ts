import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import cookie from 'cookie';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { BLUEPRINTS_LIST_KEY, BLUEPRINTS_LIST_REVISION_KEY } from 'modules/pipelines/blueprints/blueprints.constants';
import { REPEATING_LIST_KEY, REPEATING_LIST_REVISION_KEY } from 'modules/pipelines/repeating/repeating.constants';
import { PROJECT_LIST_KEY, PROJECT_LIST_REVISION_KEY } from 'modules/pipelines/projects/projects.constants';
import { generateTokens } from 'util/token.util';
import pipelines from 'modules/pipelines/pipelines.routes';
import { createScope, createEmployee, createBlueprint, createProject } from '../fixtures';

const emitToAll = vi.hoisted(() => vi.fn());
vi.mock('core/emitter', async (importOriginal) => ({
    ...(await importOriginal<typeof import('core/emitter')>()),
    emitToAll,
}));

let scope = createScope();
let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
    vi.stubEnv('JWT_ACCESS_SECRET', 'pipelines-read-access-test-access');
    vi.stubEnv('JWT_REFRESH_SECRET', 'pipelines-read-access-test-refresh');
    const app = express();
    app.use((req, _res, next) => {
        req.cookies = req.headers.cookie ? cookie.parse(req.headers.cookie) : {};
        next();
    });
    app.use(express.json());
    app.use('/pipelines', pipelines);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/pipelines`;
});

afterAll(async () => {
    vi.unstubAllEnvs();
    await new Promise((resolve) => server.close(resolve));
});

beforeEach(async () => {
    await redis.del(BLUEPRINTS_LIST_REVISION_KEY, REPEATING_LIST_REVISION_KEY, PROJECT_LIST_REVISION_KEY);
});

afterEach(async () => {
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await prisma.pipelineRepeating.deleteMany({ where: { blueprint_id: { in: scope.blueprintIds } } });
    await scope.cleanup();
    scope = createScope();
});

const signin = async (label: string, status: 'READ' | 'WRITE') => {
    const employee = await createEmployee(scope, label);
    await prisma.employeePermission.create({ data: { employee_id: employee.id, name: 'PIPELINES', status } });
    const { access_token } = await generateTokens('pipelines-read-access-test', { id: employee.id });
    const csrf = 'pipelines-read-access-csrf';
    const call = (method: string, path: string, body?: unknown) =>
        fetch(`${baseUrl}${path}`, {
            method,
            headers: {
                cookie: `access=${access_token}; csrf=${csrf}`,
                'x-csrf-token': csrf,
                ...(body ? { 'content-type': 'application/json' } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
        });
    return { employee, call };
};

const scheduleFor = async (label: string, doerId: string) => {
    const blueprint = await createBlueprint(scope, label, [{}], doerId);
    const project = await createProject(scope, blueprint.id, label);
    const repeating = await prisma.pipelineRepeating.create({
        data: {
            blueprint_id: blueprint.id,
            project_id: project.id,
            name: `Test ${label} schedule`,
            frequency: 'WEEKLY',
            starts_at: new Date(),
        },
        select: { id: true, name: true },
    });
    return { blueprint, project, repeating };
};

const ids = (list: { id: string }[]) => list.map((item) => item.id);

const listed = async (res: Response, key: 'blueprints' | 'projects' | 'repeating') =>
    ((await res.json()) as { data: Record<typeof key, { id: string }[]> }).data[key];

describe('Pipelines lists in read mode', () => {
    it('lets a read-only user list and search projects and repeating schedules of their own blueprints', async () => {
        const reader = await signin('pipelines reader', 'READ');
        const other = await createEmployee(scope, 'pipelines other doer');
        const own = await scheduleFor('reader blueprint', reader.employee.id);
        const hidden = await scheduleFor('hidden blueprint', other.id);

        for (const path of [
            '/blueprints/list',
            '/projects/list',
            '/repeating/list',
            '/projects/search?q=reader',
            '/repeating/search?q=reader',
        ]) {
            const res = await reader.call('GET', path);
            expect(res.status, path).toBe(200);
        }

        const projects = await listed(await reader.call('GET', '/projects/list'), 'projects');
        expect(ids(projects)).toContain(own.project.id);
        expect(ids(projects)).not.toContain(hidden.project.id);

        const repeating = await listed(await reader.call('GET', '/repeating/list'), 'repeating');
        expect(ids(repeating)).toContain(own.repeating.id);
        expect(ids(repeating)).not.toContain(hidden.repeating.id);

        const searched = await listed(await reader.call('GET', '/repeating/search?q=schedule'), 'repeating');
        expect(ids(searched)).toContain(own.repeating.id);
        expect(ids(searched)).not.toContain(hidden.repeating.id);
    });

    it('still refuses writes to a read-only user and still lets a writer see every schedule', async () => {
        const reader = await signin('pipelines reader writes', 'READ');
        const writer = await signin('pipelines writer', 'WRITE');
        const other = await createEmployee(scope, 'pipelines other doer two');
        const hidden = await scheduleFor('writer view blueprint', other.id);

        expect(
            (await reader.call('GET', `/repeating/check?project_id=${hidden.project.id}&frequency=DAILY`)).status,
        ).toBe(403);
        expect((await reader.call('POST', '/projects/create', {})).status).toBe(403);
        expect((await reader.call('DELETE', `/repeating/${hidden.repeating.id}/discontinue`)).status).toBe(403);

        const repeating = await listed(await writer.call('GET', '/repeating/list'), 'repeating');
        expect(ids(repeating)).toContain(hidden.repeating.id);
    });

    it('shares cache data across pipeline reads and refreshes it after changes', async () => {
        const writer = await signin('pipeline cache writer', 'WRITE');
        const reader = await signin('pipeline cache reader', 'READ');
        const { blueprint, project, repeating } = await scheduleFor('cached pipeline', reader.employee.id);
        const hidden = await scheduleFor('cached hidden pipeline', writer.employee.id);

        await writer.call('GET', '/blueprints/list');
        const blueprintRevision = await redis.get(BLUEPRINTS_LIST_REVISION_KEY);
        expect(await redis.exists(`${BLUEPRINTS_LIST_KEY}:${blueprintRevision}`)).toBe(1);
        const blueprints = await listed(await reader.call('GET', '/blueprints/search?q=cached'), 'blueprints');
        expect(ids(blueprints)).toEqual([blueprint.id]);

        const projects = await listed(await reader.call('GET', '/projects/list'), 'projects');
        const projectRevision = (await redis.get(PROJECT_LIST_REVISION_KEY))!;
        expect(await redis.exists(PROJECT_LIST_KEY(projectRevision))).toBe(1);
        expect(ids(projects)).toEqual([project.id]);
        expect(ids(await listed(await reader.call('GET', '/projects/search?q=cached'), 'projects'))).toEqual([
            project.id,
        ]);
        expect(await redis.get(PROJECT_LIST_REVISION_KEY)).toBe(projectRevision);

        await writer.call('GET', '/repeating/list');
        const repeatingRevision = await redis.get(REPEATING_LIST_REVISION_KEY);
        expect(await redis.exists(`${REPEATING_LIST_KEY}:${repeatingRevision}`)).toBe(1);
        const schedules = await listed(await reader.call('GET', '/repeating/search?q=schedule'), 'repeating');
        expect(ids(schedules)).toEqual([repeating.id]);
        expect(ids(schedules)).not.toContain(hidden.repeating.id);

        expect(
            (
                await writer.call('PUT', `/blueprints/${blueprint.id}/modify`, {
                    name: 'Updated blueprint name',
                    description: 'Updated description of the blueprint',
                })
            ).status,
        ).toBe(200);
        expect(await redis.get(BLUEPRINTS_LIST_REVISION_KEY)).toBeNull();
        expect(await redis.get(REPEATING_LIST_REVISION_KEY)).toBeNull();
        expect(await redis.get(PROJECT_LIST_REVISION_KEY)).toBeNull();
        expect(emitToAll).toHaveBeenCalledWith('pipelines:blueprint:modify', {
            blueprint: expect.objectContaining({ id: blueprint.id, name: 'Updated blueprint name' }),
        });
        expect(emitToAll).toHaveBeenCalledWith('pipelines:repeating:modify', {
            repeating: expect.objectContaining({
                id: repeating.id,
                blueprint: { id: blueprint.id, name: 'Updated blueprint name' },
            }),
        });
        expect(ids(await listed(await reader.call('GET', '/blueprints/search?q=updated'), 'blueprints'))).toEqual([
            blueprint.id,
        ]);
        expect(ids(await listed(await reader.call('GET', '/repeating/search?q=updated'), 'repeating'))).toEqual([
            repeating.id,
        ]);

        expect(
            (
                await writer.call('PUT', `/projects/${project.id}/modify`, {
                    name: 'Renamed cached project',
                    doer_mode: 'EVERYONE',
                    doer_ids: [],
                })
            ).status,
        ).toBe(200);
        expect(ids(await listed(await reader.call('GET', '/projects/search?q=renamed'), 'projects'))).toEqual([
            project.id,
        ]);
        expect(ids(await listed(await reader.call('GET', '/repeating/search?q=renamed'), 'repeating'))).toEqual([
            repeating.id,
        ]);

        expect((await writer.call('DELETE', `/repeating/${repeating.id}/discontinue`)).status).toBe(200);
        expect(ids(await listed(await reader.call('GET', '/repeating/list'), 'repeating'))).toEqual([]);

        expect(
            (
                await writer.call('POST', '/repeating/create', {
                    project_id: project.id,
                    name: 'Future schedule',
                    frequency: 'WEEKLY',
                    starts_at: '2099-01-01T12:00:00.000Z',
                })
            ).status,
        ).toBe(201);
        expect(
            await listed(await reader.call('GET', '/repeating/search?q=future&year=2099'), 'repeating'),
        ).toHaveLength(1);
        expect(await listed(await reader.call('GET', '/repeating/search?q=future&year=2098'), 'repeating')).toEqual([]);
    });
});
