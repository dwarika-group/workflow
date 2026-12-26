import { chainlistFileUrl, isChainlistFile } from 'utils/attachmentUrl';
import type { ChainlistFile } from 'utils/attachmentUrl';
import { useMemo, useState } from 'react';
import { usePreviewSource } from 'providers/PreviewProvider';
import { useToastContext } from 'providers/ToastProvider';
import type { PreviewFile } from 'providers/PreviewProvider';
import type { TaskAttachment } from 'features/chainlists/shared/series/Task.types';
import { taskFilesPreviewKey } from './ProjectTaskRow.model';
import { failureMessage } from 'services/apiClient';
import { FILE_COUNT_MESSAGE } from '@shared/upload-limits';

const MAX_STEP_FILES = 10;

interface UseTaskAttachmentsArgs {
    projectId: string;
    blueprintId: string;
    stepId: string;
    taskId: string;
    attachments: TaskAttachment[];
    onUpload: (taskId: string, files: File[]) => Promise<void>;
    onDeleteAttachment?: (taskId: string, file: ChainlistFile) => void;
    removeDisabled?: boolean;
}

interface StepFileLocation {
    projectId: string;
    blueprintId: string;
    stepId: string;
}

const fileAttachmentsOf = (attachments: TaskAttachment[]) => attachments.filter(isChainlistFile);

const buildPreviewFiles = (location: StepFileLocation, attachments: TaskAttachment[]) => {
    const place = attachments.find((a) => a.type === 'location');
    return [
        ...(place
            ? [
                  {
                      location: { lat: place.lat, lng: place.lng },
                      label: [place.area, place.city].filter(Boolean).join(', ') || 'Location',
                  },
              ]
            : []),
        ...fileAttachmentsOf(attachments).map((a, i) => ({
            url: chainlistFileUrl(location, a),
            type: a.type,
            label: `File ${i + 1}`,
        })),
    ];
};

export function useTaskAttachmentsViewModel({
    projectId,
    blueprintId,
    stepId,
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
    const previewFiles = useMemo(
        () => buildPreviewFiles({ projectId, blueprintId, stepId }, attachments),
        [projectId, blueprintId, stepId, attachments],
    );
    const openPreviewDialog = usePreviewSource(taskFilesPreviewKey(taskId), previewFiles, {
        onRemove:
            onDeleteAttachment &&
            ((file: PreviewFile) => {
                const attachment = fileAttachmentsOf(attachments).find(
                    (a) => chainlistFileUrl({ projectId, blueprintId, stepId }, a) === file.url,
                );
                if (attachment) onDeleteAttachment(taskId, attachment);
            }),
        removeDisabled,
    });

    const handleFilesSelected = (files: File[]) => {
        if (files.length === 0) return;
        if (fileCount + files.length > MAX_STEP_FILES) {
            enqueue({ message: FILE_COUNT_MESSAGE });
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
