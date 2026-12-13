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
    const id = `temp_row_${repeat.id}`;
    return {
        id,
        serial_number: serialNumber,
        created_at: repeat.created_at,
        form_data: [
            { type: 'text', label: 'Frequency', data: FREQUENCY_LABEL[repeat.frequency] },
            { type: 'text', label: 'Name', data: repeat.name },
        ],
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

export function nextPreviewSerial(project: ChainlistProjectData, confirmed: readonly { serial_number: number }[]) {
    return project.start_number ?? confirmed.reduce((max, row) => Math.max(max, row.serial_number), 0) + 1;
}
