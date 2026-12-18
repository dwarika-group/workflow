import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { redis, scanKeys } from 'config/cache.config';
import { stepSettingCreates } from 'util/settings.util';
import { fetchTimelineRows, queryTimelineRows, removeRow } from 'modules/chainlists/timeline/timeline.service';
import { createEmployee, createScope, formRecords } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

async function seedReceivings() {
    const receiving = await prisma.pipelineBlueprint.create({
        data: { name: `Test receiving ${Date.now()}`, description: 'test', form: [] },
        select: { id: true },
    });
    scope.track({ blueprintId: receiving.id });

    const order = await prisma.pipelineBlueprint.create({
        data: { name: `Test order ${Date.now()}`, description: 'test', form: [] },
        select: { id: true },
    });
    scope.track({ blueprintId: order.id });

    await prisma.pipelineBlueprintStep.create({
        data: {
            blueprint_id: order.id,
            position: 0,
            name: 'Purchase receiving',
            type: 'LINK',
            duration: 0,
            link_blueprint_id: receiving.id,
            settings: { create: stepSettingCreates({ setting_independent_form: true }) },
        },
    });

    const project = await prisma.pipelineProject.create({
        data: { blueprint_id: order.id, name: `Test project ${Date.now()}` },
        select: { id: true },
    });
    scope.track({ projectId: project.id });

    const receive = async (serial_number: number, created_at: string) =>
        (
            await prisma.chainlistRow.create({
                data: {
                    project_id: project.id,
                    blueprint_id: receiving.id,
                    serial_number,
                    records: formRecords([{ type: 'text', label: 'Delivery note', data: 'North warehouse' }]),
                    created_at: new Date(created_at),
                },
                select: { id: true },
            })
        ).id;

    const middle = await receive(1, '2026-11-04T08:05:00.000Z');
    const earliest = await receive(1, '2026-11-04T07:11:00.000Z');
    const latest = await receive(1, '2026-11-04T09:30:00.000Z');
    const orderTwo = await receive(2, '2026-11-04T06:00:00.000Z');

    return { projectId: project.id, receivingId: receiving.id, earliest, middle, latest, orderTwo };
}

const listings = async (projectId: string, receivingId: string, order: string) => {
    const pick = async (blueprintId: string | undefined, year?: string) => {
        const { blueprints } = year
            ? await queryTimelineRows(projectId, year, blueprintId, 1, order)
            : await fetchTimelineRows(projectId, blueprintId, 1, true, null, order);
        return blueprints.find((b) => b.blueprint_id === receivingId)!.rows.map((r) => r.id);
    };
    return {
        wholeProject: await pick(undefined),
        wholeProjectThisYear: await pick(undefined, '2026'),
        receivingOnly: await pick(receivingId),
        receivingOnlyThisYear: await pick(receivingId, '2026'),
    };
};

const everyListing = (ids: string[]) => ({
    wholeProject: ids,
    wholeProjectThisYear: ids,
    receivingOnly: ids,
    receivingOnlyThisYear: ids,
});

describe('timeline row order', () => {
    it('drops cached pages after row removal', async () => {
        const s = await seedReceivings();
        const initial = await fetchTimelineRows(s.projectId, s.receivingId, 1, true, null, 'NEWEST');
        const initialSearch = await queryTimelineRows(s.projectId, ' #1 ', s.receivingId);
        const [listKey] = await scanKeys(`v1:chainlists:timeline:list:${s.projectId}:*`);
        const [searchKey] = await scanKeys(`v1:chainlists:timeline:search:${s.projectId}:*`);
        const rowIds = (result: typeof initial) =>
            result.blueprints.map(({ blueprint_id, rows, pagination }) => ({
                blueprint_id,
                row_ids: rows.map(({ id }) => id),
                pagination,
            }));
        expect(JSON.parse((await redis.get(listKey!))!).data.blueprints).toEqual(rowIds(initial));
        expect(JSON.parse((await redis.get(searchKey!))!).data.blueprints).toEqual(rowIds(initialSearch));
        const [firstRow] = initial.blueprints[0]!.rows;
        expect(JSON.parse((await redis.get(`v1:chainlists:timeline:item:row:${firstRow!.id}`))!).data).toEqual(
            JSON.parse(JSON.stringify(firstRow)),
        );
        const outsider = await createEmployee(scope, 'timeline cache outsider');
        await expect(fetchTimelineRows(s.projectId, s.receivingId, 1, false, outsider.id)).rejects.toMatchObject({
            code: 403,
        });

        await expect(
            queryTimelineRows(s.projectId, '#1', s.receivingId, 1, 'NEWEST', false, outsider.id),
        ).rejects.toMatchObject({ code: 403 });

        await removeRow(s.latest);
        expect(await redis.exists(listKey!, searchKey!)).toBe(0);

        const refreshed = await fetchTimelineRows(s.projectId, s.receivingId, 1, true, null, 'NEWEST');
        expect(refreshed.blueprints[0]!.rows.map((row) => row.id)).toEqual([s.orderTwo, s.middle, s.earliest]);
        const refreshedSearch = await queryTimelineRows(s.projectId, '#1', s.receivingId, 1, 'NEWEST');
        expect(refreshedSearch.blueprints[0]!.rows.map((row) => row.id)).toEqual([s.middle, s.earliest]);
    });

    it('matches any term against project, blueprint, form, date or serial fields', async () => {
        const s = await seedReceivings();
        const all = [s.orderTwo, s.latest, s.middle, s.earliest];
        for (const [query, expected] of [
            ['"test project" "test receiving" #2', all],
            ['"delivery note" "north warehouse" #2', all],
            ['wednesday 04 november 11 2026 #2', all],
            ['#2 missing', [s.orderTwo]],
            ['"warehouse north"', []],
        ] as const) {
            const result = await queryTimelineRows(s.projectId, query, s.receivingId);
            expect(result.blueprints[0]?.rows.map(({ id }) => id) ?? []).toEqual(expected);
        }
    });

    it('lists the latest entry first among entries that share a number, for Newest', async () => {
        const s = await seedReceivings();

        expect(await listings(s.projectId, s.receivingId, 'NEWEST')).toEqual(
            everyListing([s.orderTwo, s.latest, s.middle, s.earliest]),
        );
    });

    it('lists the earliest entry first among entries that share a number, for Oldest', async () => {
        const s = await seedReceivings();

        expect(await listings(s.projectId, s.receivingId, 'OLDEST')).toEqual(
            everyListing([s.earliest, s.middle, s.latest, s.orderTwo]),
        );
    });
});
