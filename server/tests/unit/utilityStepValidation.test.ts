import { describe, it, expect } from 'vitest';
import { iStepCreate, iImport } from 'modules/pipelines/blueprints/blueprints.validation';

const DOER = 'cdoer0000000000000000001';

const normalStep = (extra: Record<string, unknown> = {}) => ({
    type: 'STEP',
    doer_ids: [DOER],
    name: 'A regular step name',
    color: null,
    duration: 30,
    ...extra,
});

const utilityStep = (extra: Record<string, unknown> = {}) => ({
    type: 'STEP',
    doer_ids: [DOER],
    name: 'A utility step name',
    color: null,
    setting_utility_mode: true,
    setting_remarks: true,
    ...extra,
});

const issuePaths = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
    result.success ? [] : result.error!.issues.map((i) => i.path.join('.'));

describe('step validation with utility mode', () => {
    it('accepts a utility step without a duration', () => {
        expect(iStepCreate.schema.safeParse(utilityStep()).success).toBe(true);
    });

    it.each([
        ['remarks only', { setting_remarks: true, setting_file_upload: 'DISABLED' }],
        ['file upload only', { setting_remarks: false, setting_file_upload: 'OPTIONAL' }],
        ['both', { setting_remarks: true, setting_file_upload: 'OPTIONAL' }],
    ])('accepts a utility step with %s', (_label, extra) => {
        expect(iStepCreate.schema.safeParse(utilityStep(extra)).success).toBe(true);
    });

    it('rejects a utility step with neither remarks nor file upload', () => {
        const result = iStepCreate.schema.safeParse(
            utilityStep({ setting_remarks: false, setting_file_upload: 'DISABLED' }),
        );
        expect(result.success).toBe(false);
        expect(issuePaths(result)).toContain('setting_remarks');
    });

    it('still requires doers and a name on a utility step', () => {
        expect(iStepCreate.schema.safeParse(utilityStep({ doer_ids: [] })).success).toBe(false);
        expect(iStepCreate.schema.safeParse(utilityStep({ name: 'short' })).success).toBe(false);
    });

    it('requires a duration of at least one minute on a regular step', () => {
        expect(iStepCreate.schema.safeParse(normalStep()).success).toBe(true);
        for (const duration of [0, undefined]) {
            const result = iStepCreate.schema.safeParse(normalStep({ duration }));
            expect(result.success).toBe(false);
            expect(issuePaths(result)).toContain('duration');
        }
        expect(iStepCreate.schema.safeParse(normalStep({ duration: -5 })).success).toBe(false);
    });

    it('does not require remarks or file upload on a regular step', () => {
        expect(iStepCreate.schema.safeParse(normalStep()).success).toBe(true);
    });

    it('defaults the utility flag to off', () => {
        const parsed = iStepCreate.schema.parse(normalStep()) as { setting_utility_mode: boolean };
        expect(parsed.setting_utility_mode).toBe(false);
    });
});

describe('import validation with utility mode', () => {
    const importStep = (extra: Record<string, unknown> = {}) => ({
        type: 'STEP',
        doer_phones: ['9876543210'],
        name: 'An imported step name',
        color: null,
        duration: 30,
        setting_utility_mode: false,
        setting_form_submit: false,
        form_links: [],
        setting_skip_action: 'CONTINUE_NEXT',
        setting_yes_jump_step_position: null,
        setting_no_jump_step_position: null,
        setting_skip_jump_step_position: null,
        ...extra,
    });

    const blueprint = (steps: Record<string, unknown>[]) => [
        {
            name: 'Imported blueprint',
            description: 'A blueprint used by the import tests',
            form: [{ label: 'Name', type: 'text', min: 1, max: 50, required: true }],
            steps,
        },
    ];

    it('accepts an imported utility step without a duration', () => {
        const step = importStep({ setting_utility_mode: true, setting_remarks: true, duration: undefined });
        expect(iImport.schema.safeParse(blueprint([step])).success).toBe(true);
    });

    it('rejects an imported utility step with neither remarks nor file upload', () => {
        const step = importStep({ setting_utility_mode: true, duration: undefined });
        expect(iImport.schema.safeParse(blueprint([step])).success).toBe(false);
    });

    it('keeps requiring a duration on an imported regular step', () => {
        expect(iImport.schema.safeParse(blueprint([importStep()])).success).toBe(true);
        expect(iImport.schema.safeParse(blueprint([importStep({ duration: undefined })])).success).toBe(false);
    });
});
