import { chainlistAttachmentUrl } from 'utils/attachmentUrl';
import { useMemo, useState } from 'react';
import { usePreviewSource } from 'providers/PreviewProvider';
import { useToastContext } from 'providers/ToastProvider';
import type { PreviewFile } from 'providers/PreviewProvider';
import type { TaskAttachment } from 'features/chainlists/shared/series/Task.types';
import { taskFilesPreviewKey } from './ProjectTaskRow.model';
import { failureMessage } from 'services/apiClient';

const MAX_STEP_FILES = 10;

interface UseTaskAttachmentsArgs {
    projectId: string;
    taskId: string;
    attachments: TaskAttachment[];
    onUpload: (taskId: string, files: File[]) => Promise<void>;
    onDeleteAttachment?: (taskId: string, url: string) => void;
    removeDisabled?: boolean;
}

const fileAttachmentsOf = (attachments: TaskAttachment[]) => attachments.filter((a) => a.type !== 'location');

const buildPreviewFiles = (projectId: string, attachments: TaskAttachment[]) => {
    const location = attachments.find((a) => a.type === 'location');
    return [
        ...(location ? [{ location: { lat: location.lat, lng: location.lng }, label: 'Location' }] : []),
        ...fileAttachmentsOf(attachments).map((a, i) => ({
            url: chainlistAttachmentUrl(projectId, 'steps', a.url),
            type: a.type,
            label: `File ${i + 1}`,
        })),
    ];
};

export function useTaskAttachmentsViewModel({
    projectId,
    taskId,
    attachments,
    onUpload,
    onDeleteAttachment,
    removeDisabled,
}: UseTaskAttachmentsArgs) {
    const { enqueue } = useToastContext();
    const [uploading, setUploading] = useState(false);
    const [previewLoading, setPreviewLoading] = useState(false);

    const fileCount = fileAttachmentsOf(attachments).length;
    const atMax = fileCount >= MAX_STEP_FILES;
    const previewFiles = useMemo(() => buildPreviewFiles(projectId, attachments), [projectId, attachments]);
    const openPreviewDialog = usePreviewSource(taskFilesPreviewKey(taskId), previewFiles, {
        onRemove:
            onDeleteAttachment &&
            ((file: PreviewFile) => {
                const attachment = fileAttachmentsOf(attachments).find(
                    ({ url }) => chainlistAttachmentUrl(projectId, 'steps', url) === file.url,
                );
                if (attachment) onDeleteAttachment(taskId, attachment.url);
            }),
        removeDisabled,
    });

    const handleFilesSelected = (files: File[]) => {
        if (files.length === 0) return;
        if (fileCount + files.length > MAX_STEP_FILES) {
            enqueue({ message: 'File limit has been reached.' });
            return;
        }
        setUploading(true);
        onUpload(taskId, files).finally(() => setUploading(false));
    };

    const openPreview = () => {
        setPreviewLoading(true);
        openPreviewDialog()
            .catch((error) => enqueue({ message: failureMessage(error, 'Failed to load preview') }))
            .finally(() => setPreviewLoading(false));
    };

    return {
        uploading,
        atMax,
        previewLoading,
        handleFilesSelected,
        openPreview,
        MAX_STEP_FILES,
    };
}
