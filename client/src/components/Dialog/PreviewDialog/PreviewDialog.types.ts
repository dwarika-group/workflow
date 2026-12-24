import type { WheelEvent } from 'react';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';

export interface PreviewDialogProps {
    isOpen: boolean;
    files: ResolvedPreviewFile[];
    canRemove: boolean;
    hideOptions: boolean;
    removeDisabled: boolean;
    confirmTarget: ResolvedPreviewFile | null;
    onClose: () => void;
    onWheel: (e: WheelEvent<HTMLDivElement>) => void;
    onRequestRemove: (file: ResolvedPreviewFile) => void;
    onCancelRemove: () => void;
    onConfirmRemove: () => void;
    onDownload: (file: ResolvedPreviewFile) => void;
}
