import { collectTaskFileUrls } from 'features/chainlists/shared/utility/attachmentCache';
import type { RowFormField } from 'features/chainlists/shared/series/Task.types';
import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';

const collectFormFileUrls = (fields: RowFormField[]): string[] =>
    fields.flatMap((f) => ((f.type === 'photos' || f.type === 'documents') && Array.isArray(f.data) ? f.data : []));

export const collectRowFileUrls = (row: TaskRow): string[] => [
    ...collectFormFileUrls(row.form_data),
    ...row.points.flatMap((p) => (p.link_form_data ? collectFormFileUrls(p.link_form_data) : [])),
    ...row.points.flatMap((p) => collectTaskFileUrls(p.attachments)),
];
