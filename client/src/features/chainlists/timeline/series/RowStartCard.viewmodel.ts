import { chainlistAttachmentUrl } from 'utils/attachmentUrl';
import { useMemo, useState } from 'react';
import { usePreviewSource } from 'providers/PreviewProvider';
import { useToastContext } from 'providers/ToastProvider';
import type { PreviewFile } from 'providers/PreviewProvider';
import { deriveTextFields, rowFilesPreviewKey } from './ProjectTaskRow.model';
import type { RowFormField } from 'features/chainlists/shared/series/Task.types';
import { failureMessage } from 'services/apiClient';

interface UseRowStartCardArgs {
    projectId: string;
    rowId: string;
    fields: RowFormField[];
    onDeleteFormPhoto?: (rowId: string, type: 'photo' | 'document', url: string) => void;
    removeDisabled?: boolean;
}

const previewFilesOf = (projectId: string, fields: RowFormField[]) =>
    fields
        .filter((f) => f.type === 'photos' || f.type === 'documents')
        .flatMap((field) =>
            (Array.isArray(field.data) ? field.data : []).map((reference) => ({
                reference,
                url: chainlistAttachmentUrl(projectId, 'forms', reference),
                label: field.label,
                type: field.type === 'documents' ? ('document' as const) : ('photo' as const),
            })),
        );

export function useRowStartCardViewModel({
    projectId,
    rowId,
    fields,
    onDeleteFormPhoto,
    removeDisabled,
}: UseRowStartCardArgs) {
    const { enqueue } = useToastContext();
    const [previewLoading, setPreviewLoading] = useState(false);

    const textFields = deriveTextFields(fields);
    const previewFiles = useMemo(() => previewFilesOf(projectId, fields), [projectId, fields]);
    const hasAttachments = previewFiles.length > 0;
    const openPreviewDialog = usePreviewSource(rowFilesPreviewKey(rowId), previewFiles, {
        onRemove:
            onDeleteFormPhoto &&
            ((file: PreviewFile) => {
                const entry = previewFiles.find(({ url }) => url === file.url);
                if (entry) onDeleteFormPhoto(rowId, entry.type, entry.reference);
            }),
        removeDisabled,
    });

    const openPreview = () => {
        setPreviewLoading(true);
        openPreviewDialog()
            .catch((error) => enqueue({ message: failureMessage(error, 'Failed to load preview') }))
            .finally(() => setPreviewLoading(false));
    };

    return {
        textFields,
        hasAttachments,
        previewLoading,
        openPreview,
    };
}
