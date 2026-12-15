import { chainlistAttachmentUrl } from 'utils/attachmentUrl';
import { collectTaskFileUrls } from 'features/chainlists/shared/utility/attachmentCache';
import type { RowFormField } from 'features/chainlists/shared/series/Task.types';
import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';

const collectFormFileUrls = (projectId: string, fields: RowFormField[]): string[] =>
    fields
        .flatMap((f) => ((f.type === 'photos' || f.type === 'documents') && Array.isArray(f.data) ? f.data : []))
        .map((reference) => chainlistAttachmentUrl(projectId, 'forms', reference));

export const collectRowFileUrls = (projectId: string, row: TaskRow): string[] => [
    ...collectFormFileUrls(projectId, row.form_data),
    ...row.points.flatMap((p) => (p.link_form_data ? collectFormFileUrls(projectId, p.link_form_data) : [])),
    ...row.points.flatMap((p) => collectTaskFileUrls(projectId, p.attachments)),
];
