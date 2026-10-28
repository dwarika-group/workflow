import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { propagateStartCardToParents } from 'modules/chainlists/timeline/timeline.propagate';
import { deleteTimelineRowWithReversal } from 'modules/chainlists/timeline/timeline.model';
import { createScope } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const qty = (value: number) => [{ type: 'number', label: 'Received Qty', data: String(value) }];

async function seedPurchaseOrder() {
    const receiving = await prisma.pipelineBlueprint.create({
        data: { name: `Test receiving ${Date.now()}`, description: 'test', form_schema: [] },
        select: { id: true },
    });
    scope.track({ blueprintId: receiving.id });

    const order = await prisma.pipelineBlueprint.create({
        data: { name: `Test order ${Date.now()}`, description: 'test', form_schema: [] },
        select: { id: true },
    });
    scope.track({ blueprintId: order.id });

    const linkStep = await prisma.pipelineBlueprintStep.create({
        data: {
            blueprint_id: order.id,
            position: 0,
            name: 'Purchase receiving',
            type: 'LINK',
            duration: 0,
            link_blueprint_id: receiving.id,
            settings: { create: stepSettingCreates({ setting_independent_schema: true }) },
        },
        select: { id: true },
    });

    const project = await prisma.pipelineProject.create({
        data: { blueprint_id: order.id, name: `Test project ${Date.now()}` },
        select: { id: true },
    });
    scope.track({ projectId: project.id });

    const orderRow = await prisma.chainlistRow.create({
        data: {
            project_id: project.id,
            blueprint_id: order.id,
            serial_number: 1,
            form_data: [],
            tasks: {
                create: [
                    { project_id: project.id, blueprint_id: order.id, step_id: linkStep.id, planned_at: new Date() },
                ],
            },
        },
        select: { tasks: { select: { id: true } } },
    });
    const linkTaskId = orderRow.tasks[0]!.id;

    const receive = async (value: number) => {
        const row = await prisma.chainlistRow.create({
            data: { project_id: project.id, blueprint_id: receiving.id, serial_number: 1, form_data: qty(value) },
            select: {
                id: true,
                project_id: true,
                blueprint_id: true,
                serial_number: true,
                form_data: true,
            },
        });
        await prisma.$transaction((tx) => propagateStartCardToParents(tx, row));
        return row;
    };

    const receivedTotal = async () => {
        const task = await prisma.chainlistRowTask.findUnique({
            where: { id: linkTaskId },
            select: { link: { select: { form_data: true } } },
        });
        const field = (task?.link?.form_data as { label: string; data: string }[] | null)?.find(
            (f) => f.label === 'Received Qty',
        );
        return Number(field?.data ?? 0);
    };

    return { receive, receivedTotal };
}

describe('received quantity total on the purchase order row', () => {
    it('adds each receiving row once', async () => {
        const { receive, receivedTotal } = await seedPurchaseOrder();
        await receive(100);
        await receive(55);
        expect(await receivedTotal()).toBe(155);
    });

    it('takes a deleted receiving row back out of the total', async () => {
        const { receive, receivedTotal } = await seedPurchaseOrder();
        const first = await receive(100);
        await receive(55);

        await deleteTimelineRowWithReversal(first);

        expect(await receivedTotal()).toBe(55);
    });
});
