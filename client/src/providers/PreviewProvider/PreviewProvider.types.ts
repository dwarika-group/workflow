import type { PDFDocumentProxy } from 'pdfjs-dist';

export interface PreviewLocation {
    lat: number;
    lng: number;
}

export interface PreviewFile {
    url?: string;
    blob?: Blob;
    label?: string;
    location?: PreviewLocation;
    type?: 'photo' | 'document';
}

export interface ResolvedPreviewFile extends PreviewFile {
    src: string;
    isObjectUrl: boolean;
    revoke?: boolean;
    pdf?: PDFDocumentProxy;
    error?: boolean;
}

export interface PreviewOpenOptions {
    key?: string;
    onRemove?: (file: PreviewFile) => void;
    removeDisabled?: boolean;
}

export interface PreviewContextValue {
    isOpen: boolean;
    open: (files: PreviewFile[], options?: PreviewOpenOptions) => Promise<void>;
    update: (key: string, files: PreviewFile[]) => void;
    close: () => void;
}
