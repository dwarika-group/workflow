import { locationResponseColumns } from '@shared/form-location';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { RowFormField, RowFormFieldInput } from 'features/chainlists/shared/series/Task.types';
import { formTextValue } from 'features/chainlists/shared/utility/formValue';
import { FREQUENCY_LABEL } from 'components/Picker/FrequencyPicker/FrequencyPicker.model';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';
import type { PipelineRepeatingData } from 'features/pipelines/repeating/series/RepeatingItem.types';

export function previewRepeatingRow(
    repeat: PipelineRepeatingData,
    blueprint: ChainlistBlueprintData,
    serialNumber: number,
): TaskRow {
    return buildPreviewRow(
        `temp_row_${repeat.id}`,
        repeat.created_at,
        [
            { type: 'text', label: 'Frequency', data: FREQUENCY_LABEL[repeat.frequency] },
            { type: 'text', label: 'Name', data: repeat.name },
        ],
        blueprint,
        serialNumber,
    );
}

export function previewFormRow(
    id: string,
    createdAt: string,
    items: RowFormFieldInput[],
    form: FormFieldConfig[],
    blueprint: Pick<ChainlistBlueprintData, 'id' | 'steps'>,
    nextSerial: number,
): TaskRow {
    const fields = new Map(form.map((field) => [field.label, field]));
    const serial = items.find((item) => fields.get(item.label)?.type === 'serial')?.data;
    const formData = items.flatMap((item): RowFormField[] => {
        const field = fields.get(item.label);
        if (field?.type === 'serial') return [];
        if (field?.type === 'location') return locationResponseColumns(field, formTextValue(item.data));
        return [{ ...item, type: field?.type ?? 'text' }];
    });
    const serialNumber = typeof serial === 'string' && /^\d+$/.test(serial) ? Number(serial) : nextSerial;
    return buildPreviewRow(id, createdAt, formData, blueprint, serialNumber);
}

function buildPreviewRow(
    id: string,
    createdAt: string,
    formData: RowFormField[],
    blueprint: Pick<ChainlistBlueprintData, 'id' | 'steps'>,
    serialNumber: number,
): TaskRow {
    return {
        id,
        serial_number: serialNumber,
        created_at: createdAt,
        form_data: formData,
        points: blueprint.steps.map(({ id: stepId }) => ({
            id: `${id}_${stepId}`,
            step_id: stepId,
            blueprint_id: blueprint.id,
            planned_at: null,
            resolution: null,
            resolved_at: null,
            attachments: [],
            remarks: null,
            chosen_doer_id: null,
            linked_row_id: null,
            link_serial_number: null,
            link_form_data: null,
        })),
    };
}

export function nextPreviewSerial(
    project: ChainlistProjectData,
    confirmed: readonly { serial_number: number }[],
    blueprintId = project.blueprint.id,
) {
    const start = blueprintId === project.blueprint.id ? (project.start_number ?? 1) : 1;
    return Math.max(start, confirmed.reduce((max, row) => Math.max(max, row.serial_number), 0) + 1);
}
