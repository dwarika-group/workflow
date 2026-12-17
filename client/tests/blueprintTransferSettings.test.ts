import { describe, it, expect, vi } from 'vitest';
import {
    buildBlueprintExport,
    buildOptimisticSteps,
    parseBlueprintImportFile,
    validateBlueprintImport,
} from 'features/pipelines/shared/utility/blueprintTransfer';
import type {
    PipelineBlueprintData,
    PipelineStep,
    FormFieldConfig,
} from 'features/pipelines/blueprints/series/BlueprintItem.types';
import {
    applyImportedForm,
    buildFormExport,
    canAppendFormField,
    parseFormImportFile,
    validateForm,
} from 'features/pipelines/blueprints/dialog/Form/FormDesignerDialog.model';
import type { Employee } from 'providers/EmployeeProvider';

vi.mock('components/FormEngine', () => import('components/FormEngine/FormEngine.model'));
vi.mock('@mui/icons-material/DeviceHubTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/ArchitectureTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/RepeatTwoTone', () => ({ default: () => null }));

const STAMP = '2026-10-27T00:00:00.000Z';
const DOER = { id: 'e1', phone: '7029015143', is_deleted: false, is_pending: false } as unknown as Employee;

const step = (blueprint: string, position: number, overrides: Partial<PipelineStep> = {}): PipelineStep => ({
    id: `${blueprint}-s${position}`,
    position,
    name: `Export settings step number ${position + 1}`,
    color: null,
    type: 'STEP',
    duration: 60,
    setting_async_mode: false,
    setting_inherit_time: false,
    setting_examine_timetable: false,
    setting_notify_doers: false,
    setting_choose_doer: false,
    setting_file_upload: 'DISABLED',
    setting_remarks: false,
    setting_form_submit: false,
    form_links: [],
    setting_record_location: false,
    setting_additional_duration: false,
    setting_utility_mode: false,
    setting_independent_form: false,
    setting_forward_uploads: false,
    setting_computed_columns: false,
    formula_data: [],
    setting_yes_action: 'CONTINUE_NEXT',
    setting_yes_jump_step_id: null,
    setting_no_action: 'STOP',
    setting_no_jump_step_id: null,
    setting_skip_action: 'CONTINUE_NEXT',
    setting_skip_jump_step_id: null,
    link_blueprint: null,
    doer_ids: [DOER.id],
    created_at: STAMP,
    updated_at: STAMP,
    ...overrides,
});

const blueprint = (
    id: string,
    name: string,
    form: FormFieldConfig[],
    steps: PipelineStep[],
): PipelineBlueprintData => ({
    id,
    name,
    description: 'Blueprint export keeps every step setting',
    form,
    steps,
    has_projects: false,
    parents: [],
    setting_independent_form: false,
    created_at: STAMP,
    updated_at: STAMP,
});

const main = blueprint(
    'main',
    'Export settings main',
    [
        { label: 'Customer', type: 'text', required: true, min: 1, max: 50, row: 1 },
        { label: 'Additional Duration', type: 'duration', required: true, default: ['HOURS', 1], row: 2 },
    ] as FormFieldConfig[],
    [
        step('main', 0, {
            color: '#1E88E5',
            duration: 90,
            setting_examine_timetable: true,
            setting_notify_doers: true,
            setting_file_upload: 'BLOCK_BOTH',
            setting_remarks: true,
            setting_record_location: true,
            setting_additional_duration: true,
            setting_yes_action: 'CONTINUE_JUMP',
            setting_yes_jump_step_id: 'main-s2',
            setting_no_action: 'RESTART_DUPLICATE',
        }),
        step('main', 1, {
            setting_inherit_time: true,
            setting_choose_doer: true,
            setting_yes_action: 'PREVIOUS_PURGE',
            setting_no_action: 'CONTINUE_JUMP',
            setting_no_jump_step_id: 'main-s4',
            setting_skip_action: 'CONTINUE_JUMP',
            setting_skip_jump_step_id: 'main-s3',
        }),
        step('main', 2, {
            duration: 0,
            setting_utility_mode: true,
            setting_async_mode: true,
            setting_remarks: true,
            setting_file_upload: 'OPTIONAL',
        }),
        step('main', 3, { setting_async_mode: true, setting_choose_doer: true, setting_skip_action: 'RESTART_PURGE' }),
        step('main', 4, {
            type: 'LINK',
            color: '#43A047',
            duration: 0,
            setting_async_mode: true,
            setting_independent_form: true,
            setting_computed_columns: true,
            formula_data: [{ label: 'Doubled', formula: 'Quantity * 2' }],
            link_blueprint: { id: 'target', name: 'Export settings target' },
            doer_ids: [],
        }),
    ],
);

const target = blueprint(
    'target',
    'Export settings target',
    [
        { label: 'Quantity', type: 'number', required: true, minLength: 1, maxLength: 5, row: 1 },
        { label: 'Serial Number', type: 'serial', required: true, row: 2 },
    ] as FormFieldConfig[],
    [step('target', 0)],
);

const settingKeys = (s: PipelineStep) =>
    Object.keys(s).filter(
        (key) => key.startsWith('setting_') || key === 'formula_data' || key === 'form_links',
    ) as (keyof PipelineStep)[];

describe('blueprint export', () => {
    it('round-trips a draft blueprint and its form with location and 100 options', async () => {
        const fields: FormFieldConfig[] = [
            {
                label: 'Position',
                type: 'location',
                required: true,
                row: 1,
                location_parts: { coordinates: true, city: false, area: true },
            },
            {
                label: 'Category',
                type: 'options',
                options: Array.from({ length: 100 }, (_, index) => `Category ${index + 1}`),
                default: 'Category 100',
            },
        ];
        const draft = { ...blueprint('draft', 'X', fields, []), description: 'x'.repeat(300) };
        const backup = new File([JSON.stringify(buildBlueprintExport(draft.id, [draft], []))], 'draft.blueprint.json');
        const imported = await parseBlueprintImportFile(backup);
        expect(validateBlueprintImport(imported, [], [])).toEqual([]);
        expect(imported.blueprints[0]).toMatchObject({
            name: 'X',
            description: draft.description,
            steps: [],
            form: fields,
        });

        const formFile = new File([JSON.stringify(buildFormExport(fields))], 'draft.form.json');
        const importedForm = await parseFormImportFile(formFile);
        const restored = applyImportedForm(importedForm.fields, [], false, false);
        expect(restored).toEqual(fields);
        expect(validateForm(restored, false, false).error).toBeUndefined();
    });

    it('allows one location alongside photos and documents, and handles duplicates on import', () => {
        const location: FormFieldConfig = {
            label: 'Site',
            type: 'location',
            location_parts: { coordinates: true, area: false },
        };
        const fields: FormFieldConfig[] = [
            location,
            { label: 'Photos', type: 'photos' },
            { label: 'Documents', type: 'documents' },
        ];
        expect(canAppendFormField(fields.slice(1), 'location')).toBe(true);
        expect(canAppendFormField(fields, 'location')).toBe(false);
        expect(validateForm(fields, false).error).toBeUndefined();

        const duplicates = [...fields, { ...location, label: 'Office' }];
        expect(applyImportedForm(duplicates, [], false, false)).toEqual(fields);
        const invalidBlueprint = blueprint('duplicate-location', 'Duplicate location', duplicates, []);
        expect(
            validateBlueprintImport(buildBlueprintExport(invalidBlueprint.id, [invalidBlueprint], []), [], []),
        ).toEqual(['Blueprint 1: invalid form.']);
    });

    it('requires saved bounds and the current blueprint step settings on import', async () => {
        const missingBounds = buildFormExport([{ label: 'Name', type: 'text' }]);
        const form = new File([JSON.stringify(missingBounds)], 'old.form.json');
        await expect(parseFormImportFile(form)).rejects.toThrow('Not a valid form export.');

        const current = buildBlueprintExport('main', [main, target], [DOER]);
        const old = JSON.parse(JSON.stringify(current));
        delete old.blueprints[0].steps[0].setting_form_submit;
        const blueprint = new File([JSON.stringify(old)], 'old.blueprint.json');
        await expect(parseBlueprintImportFile(blueprint)).rejects.toThrow('Not a valid blueprint export.');
    });

    it('rejects malformed rows when opening either backup file', async () => {
        const formFile = new File([JSON.stringify({ fields: [null] })], 'invalid.form.json');
        await expect(parseFormImportFile(formFile)).rejects.toThrow('Not a valid form export.');
        const backup = new File(
            [JSON.stringify({ blueprints: [{ form: [{ label: 'Name', type: 'text' }], steps: [null] }] })],
            'invalid.blueprint.json',
        );
        await expect(parseBlueprintImportFile(backup)).rejects.toThrow('Not a valid blueprint export.');
    });

    const file = buildBlueprintExport('main', [main, target], [DOER]);
    const [exportedMain] = file.blueprints;

    it('writes every setting of a regular step, with jumps as step positions', () => {
        main.steps
            .filter((s) => s.type === 'STEP')
            .forEach((s) => {
                const exported = exportedMain!.steps[s.position] as unknown as Record<string, unknown>;
                for (const key of settingKeys(s)) {
                    if (
                        key === 'setting_independent_form' ||
                        key === 'setting_forward_uploads' ||
                        key === 'setting_computed_columns' ||
                        key === 'formula_data'
                    )
                        continue;
                    if (key.endsWith('_jump_step_id')) {
                        const positionKey = key.replace('_jump_step_id', '_jump_step_position');
                        const jumpTo = s[key] as string | null;
                        expect(exported[positionKey], `${s.position}.${positionKey}`).toBe(
                            jumpTo ? main.steps.findIndex((t) => t.id === jumpTo) : null,
                        );
                    } else {
                        expect(exported[key], `${s.position}.${key}`).toEqual(s[key]);
                    }
                }
                expect(exported).toMatchObject({ name: s.name, color: s.color, duration: s.duration });
            });
    });

    it('writes the settings of a link step', () => {
        expect(exportedMain!.steps[4]).toEqual({
            type: 'LINK',
            name: main.steps[4]!.name,
            color: '#43A047',
            link_index: 1,
            setting_async_mode: true,
            setting_independent_form: true,
            setting_forward_uploads: false,
            setting_computed_columns: true,
            formula_data: [{ label: 'Doubled', formula: 'Quantity * 2' }],
        });
    });

    it('requires all reachable blueprints and accepts branches that share a linked target', () => {
        const form = [main.form[0]!];
        const link = (parent: string, position: number, child: string) =>
            step(parent, position, { type: 'LINK', link_blueprint: { id: child, name: child } });
        const root = blueprint('root', 'Root', form, [link('root', 0, 'left'), link('root', 1, 'right')]);
        const left = blueprint('left', 'Left', form, [link('left', 0, 'leaf')]);
        const right = blueprint('right', 'Right', form, [link('right', 0, 'leaf')]);
        const leaf = blueprint('leaf', 'Leaf', form, []);

        expect(() => buildBlueprintExport(root.id, [root, left, right], [])).toThrow(
            'Could not load the full blueprint family.',
        );
        const backup = buildBlueprintExport(root.id, [root, left, right, leaf], []);
        expect(backup.blueprints.map(({ name }) => name)).toEqual(['Root', 'Left', 'Right', 'Leaf']);
        expect(validateBlueprintImport(backup, [], [])).toEqual([]);

        const cyclic = { ...leaf, steps: [link('leaf', 0, 'root')] };
        const cyclicBackup = buildBlueprintExport(root.id, [root, left, right, cyclic], []);
        expect(validateBlueprintImport(cyclicBackup, [], [])).toContain(
            'Blueprint 4: duplicate link or circular reference.',
        );
    });

    it('produces a file that passes the import checks', () => {
        expect(validateBlueprintImport(file, [], [DOER])).toEqual([]);
    });

    it('preserves Forward Uploads through export and import', async () => {
        const link = step('main', 1, {
            type: 'LINK',
            duration: 0,
            setting_independent_form: false,
            setting_forward_uploads: true,
            link_blueprint: { id: target.id, name: target.name },
        });
        const parent = { ...main, form: [main.form[0]!], steps: [step('main', 0), link] };
        const child = { ...target, form: [target.form[0]!] };
        const exported = buildBlueprintExport(parent.id, [parent, child], [DOER]);
        const imported = await parseBlueprintImportFile(new File([JSON.stringify(exported)], 'family.blueprint.json'));
        expect(imported.blueprints[0]!.steps[1]).toMatchObject({ setting_forward_uploads: true });
        expect(validateBlueprintImport(imported, [], [DOER])).toEqual([]);
        const restored = buildOptimisticSteps(imported.blueprints[0]!, 0, ['main', 'target'], imported.blueprints, [
            DOER,
        ]);
        expect(restored[1]).toMatchObject({ setting_forward_uploads: true });
    });
});

const jumpBlueprint = (name: string, stepOverrides: Partial<PipelineStep>[]): PipelineBlueprintData =>
    blueprint(
        'jumps',
        name,
        [{ label: 'Customer', type: 'text', required: true, min: 1, max: 50, row: 1 }] as FormFieldConfig[],
        stepOverrides.map((overrides, position) => step('jumps', position, overrides)),
    );

describe('blueprint import jump targets', () => {
    it('lets one step send yes, no and skip to the same step', () => {
        const shared = jumpBlueprint('Shared jump targets', [
            {},
            {
                setting_choose_doer: true,
                setting_yes_action: 'CONTINUE_JUMP',
                setting_yes_jump_step_id: 'jumps-s3',
                setting_no_action: 'CONTINUE_JUMP',
                setting_no_jump_step_id: 'jumps-s3',
                setting_skip_action: 'CONTINUE_JUMP',
                setting_skip_jump_step_id: 'jumps-s3',
            },
            {},
            {},
        ]);
        expect(validateBlueprintImport(buildBlueprintExport('jumps', [shared], [DOER]), [], [DOER])).toEqual([]);
    });

    it('still rejects two steps that jump to the same step', () => {
        const clashing = jumpBlueprint('Clashing jump targets', [
            { setting_yes_action: 'CONTINUE_JUMP', setting_yes_jump_step_id: 'jumps-s3' },
            { setting_no_action: 'CONTINUE_JUMP', setting_no_jump_step_id: 'jumps-s3' },
            {},
            {},
        ]);
        expect(validateBlueprintImport(buildBlueprintExport('jumps', [clashing], [DOER]), [], [DOER])).toEqual([
            'Blueprint 1: duplicate jump target.',
        ]);
    });
});

describe('blueprint import doers', () => {
    const DEACTIVATED = { id: 'e2', phone: '7029015144', is_deleted: true, is_pending: false } as unknown as Employee;
    const UNKNOWN_PHONE = '7000000000';

    const fileWithDoers = (phones: string[]) => {
        const file = buildBlueprintExport('jumps', [jumpBlueprint('Doer matching', [{}, {}])], [DOER]);
        (file.blueprints[0]!.steps[1] as { doer_phones: string[] }).doer_phones = phones;
        return file;
    };

    it('skips doers who are not active employees and keeps the rest', () => {
        const file = fileWithDoers([DOER.phone, UNKNOWN_PHONE, DEACTIVATED.phone]);
        expect(validateBlueprintImport(file, [], [DOER, DEACTIVATED])).toEqual([]);
        const steps = buildOptimisticSteps(file.blueprints[0]!, 0, ['temp_0'], file.blueprints, [DOER, DEACTIVATED]);
        expect(steps[1]!.doer_ids).toEqual([DOER.id]);
    });

    it('rejects a step with no doer who is an active employee', () => {
        const file = fileWithDoers([UNKNOWN_PHONE, DEACTIVATED.phone]);
        expect(validateBlueprintImport(file, [], [DOER, DEACTIVATED])).toEqual(['Blueprint 1: no active doer.']);
    });

    it('still rejects a phone number that is not 10 digits', () => {
        const file = fileWithDoers([DOER.phone, '12345']);
        expect(validateBlueprintImport(file, [], [DOER])).toEqual(['Doer phone numbers are invalid.']);
    });
});
