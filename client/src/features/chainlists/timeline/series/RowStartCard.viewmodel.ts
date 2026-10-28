import { useState } from 'react';
import { usePreviewContext } from 'providers/PreviewProvider';
import { useToastContext } from 'providers/ToastProvider';
import type { PreviewFile } from 'providers/PreviewProvider';
import { deriveTextFields } from './ProjectTaskRow.model';
import { useFieldsScroll } from './useFieldsScroll';
import type { RowFormField } from 'features/chainlists/shared/series/Task.types';

interface UseRowStartCardArgs {
    rowId: string;
    fields: RowFormField[];
    onDeleteFormPhoto?: (rowId: string, type: 'photo' | 'document', url: string) => void;
    removeDisabled?: boolean;
}

export function useRowStartCardViewModel({ rowId, fields, onDeleteFormPhoto, removeDisabled }: UseRowStartCardArgs) {
    const { open: openPreviewDialog } = usePreviewContext();
    const { enqueue } = useToastContext();
    const [previewLoading, setPreviewLoading] = useState(false);
    const { fieldsScrollRef } = useFieldsScroll();

    const textFields = deriveTextFields(fields);
    const attachmentEntries = fields
        .filter((f) => f.type === 'photos' || f.type === 'documents')
        .flatMap((field) =>
            (Array.isArray(field.data) ? field.data : field.data ? [field.data] : []).map((url) => ({ field, url })),
        );
    const hasAttachments = attachmentEntries.length > 0;

    const openPreview = () => {
        const files: PreviewFile[] = attachmentEntries.map(({ field, url }) => ({
            url,
            label: field.label,
            type: field.type === 'documents' ? 'document' : 'photo',
        }));
        setPreviewLoading(true);
        openPreviewDialog(files, {
            onRemove:
                onDeleteFormPhoto &&
                ((file) => {
                    const entry = attachmentEntries.find((e) => e.url === file.url);
                    const type = entry?.field.type === 'documents' ? 'document' : 'photo';
                    onDeleteFormPhoto(rowId, type, file.url ?? '');
                }),
            removeDisabled,
        })
            .catch(() => enqueue({ message: 'Failed to load preview' }))
            .finally(() => setPreviewLoading(false));
    };

    return {
        textFields,
        hasAttachments,
        previewLoading,
        openPreview,
        fieldsScrollRef,
    };
}
