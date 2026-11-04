import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { fetchTimelineRows } from 'modules/chainlists/timeline/timeline.service';
import { createScope } from '../fixtures';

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
                    form_data: [],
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
    const pick = async (blueprintId: string | undefined, year: number | null) => {
        const { blueprints } = await fetchTimelineRows(projectId, blueprintId, 1, true, null, order, year);
        return blueprints.find((b) => b.blueprint_id === receivingId)!.rows.map((r) => r.id);
    };
    return {
        wholeProject: await pick(undefined, null),
        wholeProjectThisYear: await pick(undefined, 2026),
        receivingOnly: await pick(receivingId, null),
        receivingOnlyThisYear: await pick(receivingId, 2026),
    };
};

const everyListing = (ids: string[]) => ({
    wholeProject: ids,
    wholeProjectThisYear: ids,
    receivingOnly: ids,
    receivingOnlyThisYear: ids,
});

describe('timeline row order', () => {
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
