import { useEffect, useRef, useState } from 'react';
import { usePreviewContext } from 'providers/PreviewProvider';
import { useToastContext } from 'providers/ToastProvider';
import type { PreviewFile } from 'providers/PreviewProvider';
import type { TaskAttachment } from 'features/chainlists/shared/series/Task.types';

const MAX_STEP_FILES = 10;

interface UseTaskAttachmentsArgs {
    taskId: string;
    attachments: TaskAttachment[];
    onUpload: (taskId: string, files: File[]) => Promise<void>;
    onDeleteAttachment?: (taskId: string, url: string) => void;
    removeDisabled?: boolean;
}

const fileAttachmentsOf = (attachments: TaskAttachment[]) => attachments.filter((a) => a.type !== 'location');

const buildPreviewFiles = (attachments: TaskAttachment[]): PreviewFile[] => {
    const location = attachments.find((a) => a.type === 'location');
    return [
        ...(location ? [{ location: { lat: location.lat, lng: location.lng }, label: 'Location' }] : []),
        ...fileAttachmentsOf(attachments).map((a, i) => ({ url: a.url, type: a.type, label: `File ${i + 1}` })),
    ];
};

export function useTaskAttachmentsViewModel({
    taskId,
    attachments,
    onUpload,
    onDeleteAttachment,
    removeDisabled,
}: UseTaskAttachmentsArgs) {
    const { enqueue } = useToastContext();
    const { open: openPreviewDialog, update: updatePreviewDialog } = usePreviewContext();
    const [uploading, setUploading] = useState(false);
    const [previewLoading, setPreviewLoading] = useState(false);
    const isFirstRender = useRef(true);

    const fileCount = fileAttachmentsOf(attachments).length;
    const atMax = fileCount >= MAX_STEP_FILES;

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }
        updatePreviewDialog(taskId, buildPreviewFiles(attachments));
    }, [taskId, attachments, updatePreviewDialog]);

    const handleFilesSelected = (files: File[]) => {
        if (files.length === 0) return;
        if (fileCount + files.length > MAX_STEP_FILES) {
            enqueue({ message: `You can attach up to ${MAX_STEP_FILES} files per step.` });
            return;
        }
        setUploading(true);
        onUpload(taskId, files).finally(() => setUploading(false));
    };

    const openPreview = () => {
        setPreviewLoading(true);
        openPreviewDialog(buildPreviewFiles(attachments), {
            key: taskId,
            onRemove: onDeleteAttachment && ((file) => onDeleteAttachment(taskId, file.url ?? '')),
            removeDisabled,
        })
            .catch(() => enqueue({ message: 'Failed to load preview' }))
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
