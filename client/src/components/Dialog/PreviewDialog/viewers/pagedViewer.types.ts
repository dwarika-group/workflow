import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';

export interface PagedViewerProps {
    file: ResolvedPreviewFile;
    page: number;
    onPages: (count: number, labels?: string[]) => void;
}
