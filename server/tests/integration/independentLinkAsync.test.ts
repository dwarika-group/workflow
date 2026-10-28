import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import {
    addBlueprintStep,
    importBlueprintFamily,
    modifyBlueprintStep,
} from 'modules/pipelines/blueprints/blueprints.service';
import { withStepSettings } from 'util/settings.util';
import { createScope, createBlueprint, pickEmployees } from '../fixtures';

let scope = createScope();

afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const linkPayload = (targetId: string, extra: Record<string, unknown> = {}) =>
    ({
        type: 'LINK',
        name: 'Independent link integration test',
        color: null,
        link_blueprint_id: targetId,
        setting_async_mode: false,
        setting_independent_schema: true,
        formula_data: null,
        ...extra,
    }) as never;

const storedAsyncMode = async (stepId: string) =>
    withStepSettings(
        await prisma.pipelineBlueprintStep.findUniqueOrThrow({ where: { id: stepId }, include: { settings: true } }),
    ).setting_async_mode;

describe('independent schema link steps run as async', () => {
    it('stores async mode on when an independent link step is added or modified with it off', async () => {
        const [doer] = await pickEmployees(1);
        const host = await createBlueprint(scope, 'independent host', [{}], doer!.id);
        const target = await createBlueprint(scope, 'independent target', [{}], doer!.id);

        const added = await addBlueprintStep(host.id, linkPayload(target.id));
        expect(added.step.setting_async_mode).toBe(true);
        expect(await storedAsyncMode(added.step.id)).toBe(true);

        const modified = await modifyBlueprintStep(
            added.step.id,
            linkPayload(target.id, { name: 'Renamed independent link test' }),
        );
        expect(modified.step.setting_async_mode).toBe(true);
        expect(await storedAsyncMode(added.step.id)).toBe(true);
    });

    it('keeps the chosen async mode once independent schema is off', async () => {
        const [doer] = await pickEmployees(1);
        const host = await createBlueprint(scope, 'dependent host', [{}], doer!.id);
        const target = await createBlueprint(scope, 'dependent target', [{}], doer!.id);

        const added = await addBlueprintStep(host.id, linkPayload(target.id));
        const modified = await modifyBlueprintStep(
            added.step.id,
            linkPayload(target.id, { setting_independent_schema: false, setting_async_mode: false }),
        );
        expect(modified.step).toMatchObject({ setting_independent_schema: false, setting_async_mode: false });
        expect(await storedAsyncMode(added.step.id)).toBe(false);
    });

    it('stores async mode on for an imported independent link step', async () => {
        const [doer] = await pickEmployees(1);
        const { phone } = await prisma.employee.findUniqueOrThrow({ where: { id: doer!.id }, select: { phone: true } });
        const suffix = Date.now();
        const nameField = { label: 'Name', type: 'text', min: 1, max: 50, required: true };
        const items = [
            {
                name: `Test independent import parent ${suffix}`,
                description: 'A parent blueprint imported by the independent link tests',
                form_schema: [nameField],
                steps: [
                    {
                        type: 'LINK',
                        name: 'Imported independent link test',
                        color: null,
                        link_index: 1,
                        setting_async_mode: false,
                        setting_independent_schema: true,
                        formula_data: null,
                    },
                ],
            },
            {
                name: `Test independent import child ${suffix}`,
                description: 'A child blueprint imported by the independent link tests',
                form_schema: [nameField, { label: 'Serial Number', type: 'serial', required: true }],
                steps: [
                    { type: 'STEP', doer_phones: [phone], name: 'Imported child step test', color: null, duration: 30 },
                ],
            },
        ];

        const created = await importBlueprintFamily(items as never);
        const parent = created.find((b) => b.name === items[0]!.name)!;
        const child = created.find((b) => b.name === items[1]!.name)!;
        scope.track({ blueprintId: parent.id });
        scope.track({ blueprintId: child.id });

        const [link] = await prisma.pipelineBlueprintStep.findMany({
            where: { blueprint_id: parent.id },
            include: { settings: true },
        });
        expect(withStepSettings(link!)).toMatchObject({ type: 'LINK', setting_async_mode: true });
    });
});
