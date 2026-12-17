import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { importBlueprintFamily } from 'modules/pipelines/blueprints/blueprints.service';
import { iImport } from 'modules/pipelines/blueprints/blueprints.validation';
import { withStepSettings } from 'util/settings.util';
import { STEP_RECORD_SELECT, toFormLinks, toFormulaData } from 'util/stepRecord.util';
import { createScope, pickEmployees } from '../fixtures';

let scope = createScope();

afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const rnd = () => Math.random().toString(36).slice(2, 10);

const normalSettings = {
    setting_utility_mode: false,
    setting_form_submit: false,
    form_links: [],
    setting_skip_action: 'CONTINUE_NEXT',
    setting_yes_jump_step_position: null,
    setting_no_jump_step_position: null,
    setting_skip_jump_step_position: null,
};
const importFile = (phone: string, tag: string) => [
    {
        name: `Import settings ${tag}`,
        description: 'Blueprint import keeps every step setting',
        form: [
            { label: 'Customer', type: 'text', required: true, min: 1, max: 50, row: 1 },
            { label: 'Additional Duration', type: 'duration', required: true, default: ['HOURS', 1], row: 2 },
        ],
        steps: [
            {
                ...normalSettings,
                type: 'STEP',
                name: 'Import settings step one',
                color: '#1E88E5',
                duration: 90,
                doer_phones: [phone],
                setting_examine_timetable: true,
                setting_notify_doers: true,
                setting_file_upload: 'BLOCK_BOTH',
                setting_remarks: true,
                setting_record_location: true,
                setting_additional_duration: true,
                setting_yes_action: 'CONTINUE_JUMP',
                setting_yes_jump_step_position: 2,
                setting_no_action: 'RESTART_DUPLICATE',
            },
            {
                ...normalSettings,
                type: 'STEP',
                name: 'Import settings step two',
                color: null,
                duration: 60,
                doer_phones: [phone],
                setting_inherit_time: true,
                setting_choose_doer: true,
                setting_yes_action: 'PREVIOUS_PURGE',
                setting_no_action: 'CONTINUE_JUMP',
                setting_no_jump_step_position: 4,
                setting_skip_action: 'CONTINUE_JUMP',
                setting_skip_jump_step_position: 3,
            },
            {
                ...normalSettings,
                type: 'STEP',
                name: 'Import settings step three',
                color: null,
                duration: 0,
                doer_phones: [phone],
                setting_utility_mode: true,
                setting_async_mode: true,
                setting_remarks: true,
                setting_file_upload: 'OPTIONAL',
            },
            {
                ...normalSettings,
                type: 'STEP',
                name: 'Import settings step four',
                color: null,
                duration: 30,
                doer_phones: [phone],
                setting_async_mode: true,
                setting_choose_doer: true,
                setting_skip_action: 'RESTART_PURGE',
            },
            {
                type: 'LINK',
                name: 'Import settings link step',
                color: '#43A047',
                link_index: 1,
                setting_async_mode: true,
                setting_independent_form: true,
                setting_forward_uploads: false,
                setting_computed_columns: true,
                formula_data: [{ label: 'Doubled', formula: 'Quantity * 2' }],
            },
        ],
    },
    {
        name: `Import settings target ${tag}`,
        description: 'Linked blueprint for the import settings test',
        form: [
            { label: 'Quantity', type: 'number', required: true, minLength: 1, maxLength: 5, row: 1 },
            { label: 'Serial Number', type: 'serial', required: true, row: 2 },
        ],
        steps: [
            {
                ...normalSettings,
                type: 'STEP',
                name: 'Import settings target step',
                color: null,
                duration: 60,
                doer_phones: [phone],
            },
        ],
    },
];

describe('blueprint import', () => {
    it('stores a draft with no steps and preserves location and the full options list', async () => {
        const form = [
            { label: 'Position', type: 'location', location_parts: { coordinates: true, city: false, area: true } },
            {
                label: 'Category',
                type: 'options',
                options: Array.from({ length: 100 }, (_, index) => `Category ${index + 1}`),
                default: 'Category 100',
            },
        ];
        const draft = { name: 'X', description: 'x'.repeat(300), form, steps: [] };
        const file = iImport.schema.parse([draft]) as Parameters<typeof importBlueprintFamily>[0];

        const [created] = await importBlueprintFamily(file);
        scope.track({ blueprintId: created!.id });
        const stored = await prisma.pipelineBlueprint.findUniqueOrThrow({
            where: { id: created!.id },
            include: { steps: true },
        });
        expect(stored).toMatchObject(draft);
    });

    it('restores parallel branches with a shared target and rejects directed cycles', async () => {
        const link = (link_index: number) => ({
            type: 'LINK',
            name: 'Link blueprint',
            color: null,
            link_index,
            setting_forward_uploads: false,
        });
        const drafts = [[link(1), link(2)], [link(3)], [link(3)], []].map((steps, index) => ({
            name: `Branch ${index}`,
            description: 'Linked blueprint for the shared target import',
            form: [{ label: 'Name', type: 'text', min: 1, max: 100 }],
            steps,
        }));
        const parse = (payload: typeof drafts) =>
            iImport.schema.parse(payload) as Parameters<typeof importBlueprintFamily>[0];
        const cyclic = drafts.map((draft, index) => (index === 3 ? { ...draft, steps: [link(0)] } : draft));
        await expect(importBlueprintFamily(parse(cyclic))).rejects.toMatchObject({
            code: 409,
            message: 'Duplicate link or circular reference.',
        });
        const created = await importBlueprintFamily(parse(drafts));
        created.forEach(({ id }) => scope.track({ blueprintId: id }));

        const shared = created.find(({ name }) => name === 'Branch 3')!;
        expect(
            created
                .filter(({ name }) => name === 'Branch 1' || name === 'Branch 2')
                .map(({ steps }) => steps[0]!.link_blueprint?.id),
        ).toEqual([shared.id, shared.id]);
    });

    it('stores every step setting from the file, including the yes, no and skip jumps', async () => {
        const [doer] = await pickEmployees(1);
        const { phone } = await prisma.employee.findUniqueOrThrow({ where: { id: doer!.id }, select: { phone: true } });
        const file = iImport.schema.parse(importFile(phone, rnd())) as Parameters<typeof importBlueprintFamily>[0];

        const created = await importBlueprintFamily(file);
        const target = created.find((b) => b.name.startsWith('Import settings target'));
        const main = created.find((b) => b !== target);
        scope.track({ blueprintId: main!.id });
        scope.track({ blueprintId: target!.id });

        const steps = (
            await prisma.pipelineBlueprintStep.findMany({
                where: { blueprint_id: main!.id },
                orderBy: { position: 'asc' },
                include: { settings: true, records: STEP_RECORD_SELECT },
            })
        ).map(withStepSettings);
        const idAt = (position: number) => steps[position]!.id;

        file[0]!.steps.forEach((input, position) => {
            const stored = steps[position]!;
            expect(stored).toMatchObject({ name: input.name, color: input.color, type: input.type });
            for (const [key, value] of Object.entries(input)) {
                if (key.endsWith('_jump_step_position')) {
                    const jumpKey = key.replace('_jump_step_position', '_jump_step_id') as keyof typeof stored;
                    expect(stored[jumpKey], `${position}.${key}`).toBe(value === null ? null : idAt(value as number));
                } else if (key === 'formula_data') {
                    expect(toFormulaData(stored.records), `${position}.${key}`).toEqual(value);
                } else if (key === 'form_links') {
                    expect(toFormLinks(stored.records), `${position}.${key}`).toEqual(value);
                } else if (key.startsWith('setting_')) {
                    expect(stored[key as keyof typeof stored], `${position}.${key}`).toEqual(value);
                }
            }
        });
        expect(steps[0]!.duration).toBe(90);
        expect(steps[4]!.link_blueprint_id).toBe(target!.id);
    });
});

describe('blueprint import jump targets', () => {
    const fileFor = async (editMain: (steps: Record<string, unknown>[]) => void) => {
        const [doer] = await pickEmployees(1);
        const { phone } = await prisma.employee.findUniqueOrThrow({ where: { id: doer!.id }, select: { phone: true } });
        const raw = importFile(phone, rnd());
        editMain(raw[0]!.steps as Record<string, unknown>[]);
        return iImport.schema.parse(raw) as Parameters<typeof importBlueprintFamily>[0];
    };

    it('lets one step send yes, no and skip to the same step', async () => {
        const file = await fileFor((steps) =>
            Object.assign(steps[1]!, {
                setting_yes_action: 'CONTINUE_JUMP',
                setting_yes_jump_step_position: 3,
                setting_no_jump_step_position: 3,
            }),
        );

        const created = await importBlueprintFamily(file);
        created.forEach((b) => scope.track({ blueprintId: b.id }));
        const main = created.find((b) => !b.name.startsWith('Import settings target'));
        const steps = await prisma.pipelineBlueprintStep.findMany({
            where: { blueprint_id: main!.id },
            orderBy: { position: 'asc' },
            include: { settings: true },
        });
        expect(withStepSettings(steps[1]!)).toMatchObject({
            setting_yes_action: 'CONTINUE_JUMP',
            setting_yes_jump_step_id: steps[3]!.id,
            setting_no_action: 'CONTINUE_JUMP',
            setting_no_jump_step_id: steps[3]!.id,
            setting_skip_action: 'CONTINUE_JUMP',
            setting_skip_jump_step_id: steps[3]!.id,
        });
    });

    it('still rejects two steps that jump to the same step', async () => {
        const file = await fileFor((steps) => Object.assign(steps[0]!, { setting_yes_jump_step_position: 4 }));

        await expect(importBlueprintFamily(file)).rejects.toMatchObject({
            code: 422,
            message: 'Blueprint 1: duplicate jump target.',
        });
    });
});

describe('blueprint import doers', () => {
    const unusedPhone = async (): Promise<string> => {
        for (;;) {
            const phone = String(6000000000 + Math.floor(Math.random() * 999999999));
            const taken = await prisma.employee.findUnique({ where: { phone }, select: { id: true } });
            if (!taken) return phone;
        }
    };

    const fileWithDoers = async (stepIndex: number, phones: (known: string, missing: string) => string[]) => {
        const [doer] = await pickEmployees(1);
        const { phone } = await prisma.employee.findUniqueOrThrow({ where: { id: doer!.id }, select: { phone: true } });
        const raw = importFile(phone, rnd());
        (raw[0]!.steps[stepIndex] as { doer_phones: string[] }).doer_phones = phones(phone, await unusedPhone());
        return { doerId: doer!.id, file: iImport.schema.parse(raw) as Parameters<typeof importBlueprintFamily>[0] };
    };

    it('skips doers who are not active employees and keeps the rest', async () => {
        const { doerId, file } = await fileWithDoers(0, (known, missing) => [known, missing]);

        const created = await importBlueprintFamily(file);
        created.forEach((b) => scope.track({ blueprintId: b.id }));
        const main = created.find((b) => !b.name.startsWith('Import settings target'));
        const first = await prisma.pipelineBlueprintStep.findFirstOrThrow({
            where: { blueprint_id: main!.id, position: 0 },
            include: { doers: true },
        });
        expect(first.doers.map((d) => d.doer_id)).toEqual([doerId]);
    });

    it('rejects a step with no doer who is an active employee', async () => {
        const { file } = await fileWithDoers(1, (_known, missing) => [missing]);

        await expect(importBlueprintFamily(file)).rejects.toMatchObject({
            code: 422,
            message: 'Blueprint 1: no active doer.',
        });
    });
});
