import { describe, it, expect } from 'vitest';
import { collectRowFileUrls } from 'features/chainlists/timeline/utility/rowAttachments';
import { formDataHasFile } from 'features/chainlists/shared/utility/chainlistFiles';
import { buildExamplePayload } from 'features/pipelines/projects/dialog/FormSettings/FormSettingsDialog.model';
import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';

const formPhoto = { type: 'photo' as const, name: `${'1'.repeat(26)}.webp` };
const linkDocument = { type: 'document' as const, name: `${'2'.repeat(26)}.pdf` };
const stepPhoto = { type: 'photo' as const, name: `${'3'.repeat(26)}.webp` };

const row = {
    id: 'row',
    serial_number: 1,
    created_at: '',
    form_data: [
        { type: 'text', label: 'Name', data: 'Asha' },
        { type: 'photos', label: 'Photos', data: [formPhoto, 'blob:staged', 'photos/stale.webp'] },
    ],
    points: [
        {
            id: 'task',
            step_id: 'step',
            blueprint_id: 'host',
            attachments: [{ type: 'location', lat: 1, lng: 2 }, stepPhoto, { url: '/old', type: 'photo' }],
            link_form_data: [{ type: 'documents', label: 'Docs', data: [linkDocument] }],
        },
    ],
} as unknown as TaskRow;

describe('chainlist file urls', () => {
    it('builds form, link snapshot and step urls from ids and skips stale shapes', () => {
        expect(collectRowFileUrls('project', 'host', row)).toEqual([
            `/api/v1/chainlists/projects/project/blueprints/host/types/photo/files/${formPhoto.name}/show`,
            `/api/v1/chainlists/projects/project/blueprints/host/steps/step/types/document/files/${linkDocument.name}/show`,
            `/api/v1/chainlists/projects/project/blueprints/host/steps/step/types/photo/files/${stepPhoto.name}/show`,
        ]);
    });

    it('finds a form file in any photos or documents field by name and type', () => {
        const fields = [
            { type: 'photos' as const, label: 'First', data: [] },
            { type: 'photos' as const, label: 'Second', data: [formPhoto] },
        ];
        expect(formDataHasFile(fields, formPhoto)).toBe(true);
        expect(formDataHasFile(fields, { type: 'document', name: formPhoto.name })).toBe(false);
    });

    it('documents uploaded files as type and name objects', () => {
        const form = [
            { type: 'photos', label: 'Photos', min: 2 },
            { type: 'documents', label: 'Docs' },
        ] as FormFieldConfig[];
        const [photos, documents] = JSON.parse(buildExamplePayload(form)) as {
            data: { type: string; name: string }[];
        }[];
        expect(photos!.data).toHaveLength(2);
        expect(photos!.data.every((file) => file.type === 'photo' && /^\d{26}\.webp$/.test(file.name))).toBe(true);
        expect(documents!.data).toEqual([{ type: 'document', name: expect.stringMatching(/^\d{26}\.pdf$/) }]);
    });
});
