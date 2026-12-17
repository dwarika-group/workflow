import { afterEach, describe, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import { addTimelineRow, fetchPublicForm, requireAuthenticatedFormEntry } from 'modules/chainlists/chainlists.service';
import { upsertProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import { iCreate, iFormUpdate, iImport } from 'modules/pipelines/blueprints/blueprints.validation';
import { createScope, createBlueprint, createProject, pickEmployees, rowFormData } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const setup = async () => {
    const [doer] = await pickEmployees(1);
    const blueprint = await createBlueprint(scope, 'limited form', [{}], doer!.id);
    const project = await createProject(scope, blueprint.id, 'limited form');
    await prisma.pipelineBlueprint.update({
        where: { id: blueprint.id },
        data: {
            form: [
                {
                    label: 'Location',
                    type: 'location',
                    required: true,
                    location_parts: { area: true, coordinates: true },
                },
            ],
        },
    });
    return {
        projectId: project.id,
        blueprintId: blueprint.id,
        setLimits: (patch: { serial_number_limit?: number | null; date_limit?: string | null }) =>
            upsertProjectFormSetting(project.id, blueprint.id, {
                setting_internal_form_enabled: true,
                setting_external_form_enabled: true,
                ...patch,
            }),
    };
};

describe('Timeline form response limits', () => {
    it('uses the serial number, blocks concurrent excess submissions and stores selected location columns', async () => {
        const { projectId, blueprintId, setLimits } = await setup();
        await setLimits({ serial_number_limit: 1 });
        const data = [{ label: 'Location', data: ['22.5726, 88.3639', 'Kolkata', 'Park Street'] }];
        const result = await Promise.allSettled([
            addTimelineRow(projectId, data, blueprintId),
            addTimelineRow(projectId, data, blueprintId),
        ]);

        expect(
            result.filter((submission) => submission.status === 'fulfilled'),
            result.map((item) => (item.status === 'rejected' ? String(item.reason) : '')).join(' | '),
        ).toHaveLength(1);
        expect(result.find((submission) => submission.status === 'rejected')).toMatchObject({
            reason: { message: 'Form has reached its serial number limit.' },
        });
        const rows = await prisma.chainlistRow.findMany({
            where: { blueprint_id: blueprintId, project_id: projectId },
        });
        expect(rows[0]).toMatchObject({ serial_number: 1 });
        expect(await rowFormData(rows[0]!.id)).toEqual([
            { type: 'text', label: 'Location / Coordinates', data: '22.5726, 88.3639' },
            { type: 'text', label: 'Location / Area', data: 'Park Street' },
        ]);
        expect(await fetchPublicForm(projectId, blueprintId)).toMatchObject({
            response_limit_message: 'Form has reached its serial number limit.',
            form: [],
        });
        await expect(requireAuthenticatedFormEntry(projectId, blueprintId, null)).rejects.toThrow(
            'serial number limit',
        );
    });

    it('rejects a past date limit when saving and closes both forms once a stored date limit has passed', async () => {
        const { projectId, blueprintId, setLimits } = await setup();
        await expect(setLimits({ date_limit: '2000-01-01' })).rejects.toThrow('Choose a future date limit.');
        await setLimits({ date_limit: '2099-12-31', serial_number_limit: 1000 });
        await prisma.pipelineProjectSetting.updateMany({
            where: { project_id: projectId, blueprint_id: blueprintId, name: 'INTERNAL_FORM_ENABLED' },
            data: { date_limit: new Date('2000-01-01T00:00:00Z') },
        });

        expect(await fetchPublicForm(projectId, blueprintId)).toMatchObject({
            response_limit_message: 'Form date limit has passed.',
        });
        await expect(requireAuthenticatedFormEntry(projectId, blueprintId, null)).rejects.toThrow(
            'date limit has passed',
        );
        await setLimits({ date_limit: null });
        expect(await fetchPublicForm(projectId, blueprintId)).toMatchObject({ form: expect.any(Array) });
    });

    it('validates options and location settings in the blueprint form schema', () => {
        const options = Array.from({ length: 100 }, (_, index) => `Option ${index + 1}`);
        const field = { type: 'options', label: 'Choice', options };
        expect(iFormUpdate.schema.safeParse({ form: [field] }).success).toBe(true);
        expect(iFormUpdate.schema.safeParse({ form: [{ ...field, options: [...options, 'Extra'] }] }).success).toBe(
            false,
        );
        expect(
            iFormUpdate.schema.safeParse({
                form: [{ type: 'location', label: 'Location', location_parts: { area: false } }],
            }).success,
        ).toBe(false);
    });

    it('preserves location settings and rejects a second location on create, update, and import', () => {
        const location = {
            type: 'location',
            label: 'Site',
            required: true,
            row: 1,
            location_parts: { coordinates: true, city: false, area: true },
        };
        const blueprint = { name: 'Location form', description: 'A form with location.', form: [location], steps: [] };
        expect(iFormUpdate.schema.parse(blueprint)).toMatchObject({ form: [location] });
        expect(iCreate.schema.parse(blueprint)).toMatchObject({ form: [location] });
        expect(iImport.schema.parse([blueprint])).toMatchObject([{ form: [location] }]);

        const duplicate = { ...blueprint, form: [location, { ...location, label: 'Office' }] };
        for (const result of [
            iFormUpdate.schema.safeParse(duplicate),
            iCreate.schema.safeParse(duplicate),
            iImport.schema.safeParse([duplicate]),
        ]) {
            expect(result.error?.issues.map(({ message }) => message)).toContain('Only one location field.');
        }
    });
});
