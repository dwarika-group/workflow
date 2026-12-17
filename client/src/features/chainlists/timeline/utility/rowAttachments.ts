import { collectFormFileUrls, collectTaskFileUrls } from 'features/chainlists/shared/utility/chainlistFiles';
import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';

export const collectRowFileUrls = (projectId: string, blueprintId: string, row: TaskRow): string[] => [
    ...collectFormFileUrls({ projectId, blueprintId }, row.form_data),
    ...row.points.flatMap((p) =>
        p.link_form_data && p.blueprint_id && p.step_id
            ? collectFormFileUrls({ projectId, blueprintId: p.blueprint_id, stepId: p.step_id }, p.link_form_data)
            : [],
    ),
    ...row.points.flatMap((p) => collectTaskFileUrls(projectId, p)),
];
