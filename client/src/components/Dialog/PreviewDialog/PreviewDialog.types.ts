import type { WheelEvent } from 'react';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';

export interface PreviewDialogProps {
    isOpen: boolean;
    files: ResolvedPreviewFile[];
    onRemove?: (file: ResolvedPreviewFile) => void;
    removeDisabled?: boolean;
    confirmTarget: ResolvedPreviewFile | null;
    onClose: () => void;
    onWheel: (e: WheelEvent<HTMLDivElement>) => void;
    onRequestRemove: (index: number) => void;
    onCancelRemove: () => void;
    onConfirmRemove: () => void;
    onDownload: (file: ResolvedPreviewFile) => void;
}
