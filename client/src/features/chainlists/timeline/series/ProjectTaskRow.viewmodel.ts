import type { RowFormField } from 'features/chainlists/shared/series/Task.types';
import type { ProjectTaskRowProps, OrderedPoint } from './ProjectTaskRow.types';

const EMPTY_FORM_DATA: RowFormField[] = [];

export function useProjectTaskRowViewModel({
    row,
    steps,
    getLinkFormData,
}: Pick<ProjectTaskRowProps, 'row' | 'steps' | 'getLinkFormData'>) {
    const orderedPoints: OrderedPoint[] = steps.flatMap((step) => {
        const pointIndex = row.points.findIndex((p) => p.step_id === step.id);
        return pointIndex === -1 ? [] : [{ step, point: row.points[pointIndex], pointIndex }];
    });

    const linkFieldsByStep = new Map<number, RowFormField[]>();
    for (const step of steps) {
        if (step.type !== 'LINK') continue;
        const point = row.points.find((p) => p.step_id === step.id);
        if (!point) continue;
        const confirmed = point.link_form_data ?? EMPTY_FORM_DATA;
        linkFieldsByStep.set(
            step.position + 1,
            step.setting_independent_schema && step.link_blueprint
                ? getLinkFormData(step.link_blueprint.id, row.serial_number, confirmed)
                : confirmed,
        );
    }

    return { orderedPoints, linkFieldsByStep };
}
