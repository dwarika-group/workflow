import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import cookie from 'cookie';
import { prisma } from 'config/database.config';
import { dropByPattern, redis } from 'config/cache.config';
import { PIPELINE_ITEM_KEY, PIPELINE_LIST_KEY } from 'modules/pipelines/pipelines.constants';
import { generateTokens } from 'util/token.util';
import pipelines from 'modules/pipelines/pipelines.routes';
import { errorHandler } from 'middleware/error.middleware';
import { createScope, createEmployee, createBlueprint, createProject } from '../fixtures';
import { REPEATING_MAX } from 'config/env.config';
import { PAGINATION_MAX } from 'config/env.config';

const emitToUsers = vi.hoisted(() => vi.fn());
vi.mock('core/emitter', async (importOriginal) => ({
    ...(await importOriginal<typeof import('core/emitter')>()),
    emitToUsers,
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
    app.use(errorHandler);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/pipelines`;
});

afterAll(async () => {
    vi.unstubAllEnvs();
    await new Promise((resolve) => server.close(resolve));
});

beforeEach(async () => {
    await dropByPattern('v1:pipelines:*');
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

        const checkPath = `/repeating/check/projects/${hidden.project.id}/frequencies`;
        expect((await reader.call('GET', `${checkPath}/WEEKLY`)).status).toBe(403);
        await prisma.pipelineRepeating.createMany({
            data: Array.from({ length: REPEATING_MAX - 1 }, (_, index) => ({
                blueprint_id: hidden.blueprint.id,
                project_id: hidden.project.id,
                name: `Test weekly schedule ${index}`,
                frequency: 'WEEKLY' as const,
                starts_at: new Date(Date.now() + 86_400_000),
            })),
        });
        for (const [frequency, limitReached] of [
            ['WEEKLY', true],
            ['DAILY', false],
        ] as const) {
            const response = await writer.call('GET', `${checkPath}/${frequency}`);
            expect(response.status).toBe(200);
            expect(await response.json()).toMatchObject({ data: { limit_reached: limitReached } });
        }
        expect((await writer.call('GET', `${checkPath}/INVALID`)).status).toBe(422);
        expect((await writer.call('GET', '/repeating/check/projects/invalid/frequencies/DAILY')).status).toBe(422);
        expect(
            (await writer.call('GET', `/repeating/check?project_id=${hidden.project.id}&frequency=DAILY`)).status,
        ).toBe(404);
        expect((await reader.call('POST', '/projects/create', {})).status).toBe(403);
        expect((await reader.call('DELETE', `/repeating/${hidden.repeating.id}/discontinue`)).status).toBe(403);

        const repeating = await listed(await writer.call('GET', '/repeating/list'), 'repeating');
        expect(ids(repeating)).toContain(hidden.repeating.id);
    });

    it('adds and modifies links to an existing blueprint that already has a project', async () => {
        const writer = await signin('pipelines linked project writer', 'WRITE');
        const target = await createBlueprint(scope, 'existing link target', [{}], writer.employee.id);
        const project = await createProject(scope, target.id, 'existing link target');
        const host = await createBlueprint(scope, 'new link host', [{}], writer.employee.id);
        const path = `/blueprints/${host.id}/steps`;
        const payload = { type: 'LINK', name: 'Link to existing blueprint', link_blueprint_id: target.id };

        const created = await writer.call('POST', `${path}/create`, payload);
        expect(created.status).toBe(201);
        const {
            data: { step },
        } = (await created.json()) as { data: { step: { id: string; link_blueprint: { id: string } } } };
        expect(step.link_blueprint.id).toBe(target.id);

        const modified = await writer.call('PUT', `${path}/${step.id}/modify`, {
            ...payload,
            name: 'Modify existing link',
        });
        expect(modified.status).toBe(200);
        expect((await writer.call('POST', `${path}/create`, payload)).status).toBe(409);
        expect((await writer.call('POST', `${path}/create`, { ...payload, link_blueprint_id: host.id })).status).toBe(
            422,
        );

        const updatedForm = await writer.call('PUT', `/blueprints/${target.id}/form/modify`, {
            form: [{ label: 'Name', type: 'text', min: 1, max: 100, required: true, row: 1 }],
        });
        expect(updatedForm.status).toBe(200);
        expect(
            await prisma.pipelineProject.findUnique({ where: { id: project.id }, select: { blueprint_id: true } }),
        ).toEqual({ blueprint_id: target.id });
    });

    it('searches quoted phrases, employee details and calendar dates with OR matching', async () => {
        const reader = await signin('Pipelines Search Person', 'READ');
        await prisma.employee.update({
            where: { id: reader.employee.id },
            data: { designation: 'Night supervisor', department: 'Fulfilment' },
        });
        const matching = await scheduleFor('west depot', reader.employee.id);
        const other = await scheduleFor('west only', reader.employee.id);
        const reversed = await scheduleFor('depot west', reader.employee.id);
        const date = new Date('2026-12-11T09:00:00.000Z');
        await Promise.all([
            prisma.pipelineBlueprint.update({ where: { id: matching.blueprint.id }, data: { created_at: date } }),
            prisma.pipelineProject.update({
                where: { id: matching.project.id },
                data: { created_at: date, name: 'Test west depot distribution hub' },
            }),
            prisma.pipelineRepeating.update({ where: { id: matching.repeating.id }, data: { starts_at: date } }),
            prisma.pipelineRepeating.updateMany({
                where: { id: { in: [other.repeating.id, reversed.repeating.id] } },
                data: { starts_at: new Date('2026-10-15T09:00:00.000Z'), created_at: new Date('2026-09-15') },
            }),
        ]);

        for (const [collection, expected, query] of [
            ['blueprints', [matching.blueprint.id, other.blueprint.id], '"distribution hub" "west only"'],
            ['projects', [matching.project.id, other.project.id, reversed.project.id], '"west depot" fulfilment'],
            ['repeating', [matching.repeating.id, other.repeating.id], '"Friday December 11" "west only"'],
        ] as const) {
            const path = `/${collection}/search?${new URLSearchParams({ q: query })}`;
            const sorted = [...expected].sort();
            expect(ids(await listed(await reader.call('GET', path), collection)).sort()).toEqual(sorted);
            expect(ids(await listed(await reader.call('GET', path), collection)).sort()).toEqual(sorted);
            expect((await reader.call('GET', `/${collection}/search?q=west&year=2026`)).status).toBe(422);
        }
    });

    it('sorts Pipeline lists and searches before applying shared pagination', async () => {
        const reader = await signin('Pipelines Ordering Reader', 'READ');
        const fixtures = await Promise.all(
            ['pear', 'apple', 'plum'].map((name) => scheduleFor(`pipelinetag ${name}`, reader.employee.id)),
        );
        for (const [index, fixture] of fixtures.entries()) {
            const date = new Date(Date.UTC(2026, 10, index + 1));
            await Promise.all([
                prisma.pipelineBlueprint.update({ where: { id: fixture.blueprint.id }, data: { created_at: date } }),
                prisma.pipelineProject.update({ where: { id: fixture.project.id }, data: { created_at: date } }),
                prisma.pipelineRepeating.update({ where: { id: fixture.repeating.id }, data: { created_at: date } }),
            ]);
        }
        const byName = [fixtures[1]!, fixtures[0]!, fixtures[2]!];
        for (const [collection, [reversed, reversedIds], [natural, naturalIds]] of [
            [
                'blueprints',
                ['DSC', byName.map(({ blueprint }) => blueprint.id).reverse()],
                ['ASC', byName.map(({ blueprint }) => blueprint.id)],
            ],
            [
                'projects',
                ['DSC', byName.map(({ project }) => project.id).reverse()],
                ['ASC', byName.map(({ project }) => project.id)],
            ],
            [
                'repeating',
                ['OLD', fixtures.map(({ repeating }) => repeating.id)],
                ['NEW', fixtures.map(({ repeating }) => repeating.id).reverse()],
            ],
        ] as const) {
            for (const path of [`/${collection}/list?`, `/${collection}/search?q=pipelinetag&`]) {
                expect(ids(await listed(await reader.call('GET', `${path}order=${reversed}`), collection))).toEqual(
                    reversedIds.slice(0, PAGINATION_MAX),
                );
                expect(ids(await listed(await reader.call('GET', `${path}order=${natural}`), collection))).toEqual(
                    naturalIds.slice(0, PAGINATION_MAX),
                );
                if (PAGINATION_MAX < reversedIds.length) {
                    expect(
                        ids(await listed(await reader.call('GET', `${path}order=${reversed}&page=2`), collection)),
                    ).toEqual(reversedIds.slice(PAGINATION_MAX, PAGINATION_MAX * 2));
                }
            }
            const rejected = collection === 'repeating' ? 'ASC' : 'NEW';
            expect((await reader.call('GET', `/${collection}/list?order=${rejected}`)).status).toBe(422);
        }
    });

    it('caches pipeline reads per access and drops them after changes', async () => {
        const writer = await signin('pipeline cache writer', 'WRITE');
        const reader = await signin('pipeline cache reader', 'READ');
        const { blueprint, project, repeating } = await scheduleFor('cached pipeline', reader.employee.id);
        const hidden = await scheduleFor('cached hidden pipeline', writer.employee.id);

        await writer.call('GET', '/blueprints/list');
        const blueprintsKey = PIPELINE_LIST_KEY('blueprints', true, writer.employee.id, 'ASC');
        expect(await redis.exists(blueprintsKey)).toBe(1);
        const blueprintItemKey = PIPELINE_ITEM_KEY('blueprints', blueprint.id);
        expect(await redis.exists(blueprintItemKey)).toBe(1);
        const blueprints = await listed(await reader.call('GET', '/blueprints/search?q=cached'), 'blueprints');
        expect(ids(blueprints)).toEqual([blueprint.id]);

        const projects = await listed(await reader.call('GET', '/projects/list'), 'projects');
        const projectsKey = PIPELINE_LIST_KEY('projects', false, reader.employee.id, 'ASC');
        expect(await redis.exists(projectsKey)).toBe(1);
        const projectItemKey = PIPELINE_ITEM_KEY('projects', project.id);
        expect(await redis.exists(projectItemKey)).toBe(1);
        expect(ids(projects)).toEqual([project.id]);
        expect(ids(await listed(await reader.call('GET', '/projects/search?q=cached'), 'projects'))).toEqual([
            project.id,
        ]);
        expect(await redis.exists(projectsKey)).toBe(1);

        await writer.call('GET', '/repeating/list');
        const repeatingKey = PIPELINE_LIST_KEY('repeating', true, writer.employee.id, 'NEW');
        expect(await redis.exists(repeatingKey)).toBe(1);
        const repeatingItemKey = PIPELINE_ITEM_KEY('repeating', repeating.id);
        expect(await redis.exists(repeatingItemKey)).toBe(1);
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
        expect(
            await redis.exists(
                blueprintsKey,
                repeatingKey,
                projectsKey,
                blueprintItemKey,
                projectItemKey,
                repeatingItemKey,
            ),
        ).toBe(0);
        expect(emitToUsers).toHaveBeenCalledWith(
            expect.arrayContaining([reader.employee.id, writer.employee.id]),
            'pipelines:blueprint:modify',
            {
                blueprint: expect.objectContaining({ id: blueprint.id, name: 'Updated blueprint name' }),
            },
        );
        expect(emitToUsers).toHaveBeenCalledWith(
            expect.arrayContaining([reader.employee.id, writer.employee.id]),
            'pipelines:repeating:modify',
            {
                repeating: expect.objectContaining({
                    id: repeating.id,
                    blueprint: { id: blueprint.id, name: 'Updated blueprint name' },
                }),
            },
        );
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

        expect((await writer.call('DELETE', `/repeating/${repeating.id}/discontinue`)).status).toBe(204);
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
        expect(await listed(await reader.call('GET', '/repeating/search?q=future%202099'), 'repeating')).toHaveLength(
            1,
        );
        expect(await listed(await reader.call('GET', '/repeating/search?q=2098'), 'repeating')).toEqual([]);
    });
});

describe('Pipelines mutation reconciliation', () => {
    it('returns 204 for each first and repeated deletion', async () => {
        const writer = await signin('pipeline delete reconciliation', 'WRITE');
        const { blueprint, project, repeating } = await scheduleFor('pipeline deleting', writer.employee.id);
        const step = blueprint.steps[0]!;
        const paths = [
            `/repeating/${repeating.id}/discontinue`,
            `/projects/${project.id}/remove`,
            `/blueprints/${blueprint.id}/steps/${step.id}/remove`,
            `/blueprints/${blueprint.id}/remove`,
        ];
        for (const path of paths) {
            const responses = await Promise.all([writer.call('DELETE', path), writer.call('DELETE', path)]);
            expect(
                responses.map(({ status }) => status),
                path,
            ).toEqual([204, 204]);
            for (const response of responses) expect(await response.text()).toBe('');
        }
        expect(
            (
                await writer.call('PUT', `/blueprints/${blueprint.id}/modify`, {
                    name: 'Missing blueprint',
                    description: 'A valid description',
                })
            ).status,
        ).toBe(404);
    });

    it('allows REPEATING_MAX schedules per project and frequency, then returns 409', async () => {
        const writer = await signin('pipeline duplicate repeating', 'WRITE');
        const { blueprint, project } = await scheduleFor('pipeline schedule conflict', writer.employee.id);
        const create = (name: string) =>
            writer.call('POST', '/repeating/create', {
                project_id: project.id,
                name,
                frequency: 'WEEKLY',
                starts_at: new Date(Date.now() + 86_400_000).toISOString(),
            });
        expect((await create('Test second schedule')).status).toBe(201);
        await prisma.pipelineRepeating.createMany({
            data: Array.from({ length: REPEATING_MAX - 2 }, (_, index) => ({
                blueprint_id: blueprint.id,
                project_id: project.id,
                name: `Test weekly schedule ${index}`,
                frequency: 'WEEKLY' as const,
                starts_at: new Date(Date.now() + 86_400_000),
            })),
        });
        const response = await create('Test over the limit');
        expect(response.status).toBe(409);
        expect(await response.json()).toMatchObject({ message: 'Repeating chaintask limit reached.' });
        expect(await prisma.pipelineRepeating.count({ where: { project_id: project.id, frequency: 'WEEKLY' } })).toBe(
            REPEATING_MAX,
        );
    });

    it('rejects stale reorders and leaves the first device’s order in place', async () => {
        const writer = await signin('pipeline reorder conflict', 'WRITE');
        const blueprint = await createBlueprint(scope, 'pipeline concurrent order', [{}, {}, {}], writer.employee.id);
        const initial = ids(blueprint.steps);
        const path = `/blueprints/${blueprint.id}/steps`;
        const body = { step_a_id: initial[0], step_b_id: initial[1], expected_step_ids: initial };

        const responses = await Promise.all([
            writer.call('PATCH', `${path}/swap`, body),
            writer.call('PATCH', `${path}/swap`, body),
        ]);
        expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
        expect((await writer.call('PATCH', `${path}/move`, body)).status).toBe(409);
        const steps = await prisma.pipelineBlueprintStep.findMany({
            where: { blueprint_id: blueprint.id },
            orderBy: { position: 'asc' },
            select: { id: true },
        });
        expect(ids(steps)).toEqual([initial[1], initial[0], initial[2]]);
    });
});
