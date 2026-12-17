import { chainlistFileUrl, isChainlistFile } from 'utils/attachmentUrl';
import type { ChainlistFile } from 'utils/attachmentUrl';
import { useMemo, useState } from 'react';
import { usePreviewSource } from 'providers/PreviewProvider';
import { useToastContext } from 'providers/ToastProvider';
import type { PreviewFile } from 'providers/PreviewProvider';
import { deriveTextFields, rowFilesPreviewKey } from './ProjectTaskRow.model';
import type { RowFormField } from 'features/chainlists/shared/series/Task.types';
import { failureMessage } from 'services/apiClient';

interface UseRowStartCardArgs {
    projectId: string;
    blueprintId: string;
    rowId: string;
    fields: RowFormField[];
    onDeleteFormPhoto?: (rowId: string, file: ChainlistFile) => void;
    removeDisabled?: boolean;
}

const previewFilesOf = (projectId: string, blueprintId: string, fields: RowFormField[]) =>
    fields
        .filter((f) => f.type === 'photos' || f.type === 'documents')
        .flatMap((field) =>
            (Array.isArray(field.data) ? field.data : []).map((value) => ({
                file: isChainlistFile(value) ? value : null,
                url: chainlistFileUrl({ projectId, blueprintId }, value),
                label: field.label,
                type: isChainlistFile(value)
                    ? value.type
                    : field.type === 'documents'
                      ? ('document' as const)
                      : ('photo' as const),
            })),
        );

export function useRowStartCardViewModel({
    projectId,
    blueprintId,
    rowId,
    fields,
    onDeleteFormPhoto,
    removeDisabled,
}: UseRowStartCardArgs) {
    const { enqueue } = useToastContext();
    const [previewLoading, setPreviewLoading] = useState(false);

    const textFields = deriveTextFields(fields);
    const previewFiles = useMemo(
        () => previewFilesOf(projectId, blueprintId, fields),
        [projectId, blueprintId, fields],
    );
    const hasAttachments = previewFiles.length > 0;
    const openPreviewDialog = usePreviewSource(rowFilesPreviewKey(rowId), previewFiles, {
        onRemove:
            onDeleteFormPhoto &&
            ((file: PreviewFile) => {
                const entry = previewFiles.find(({ url }) => url === file.url);
                if (entry?.file) onDeleteFormPhoto(rowId, entry.file);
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
