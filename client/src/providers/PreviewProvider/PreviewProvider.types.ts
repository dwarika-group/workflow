import type { DialogItemBinding } from 'components/Dialog/itemBinding';
import type { PDFDocumentProxy } from 'pdfjs-dist';

export interface PreviewLocation {
    lat: number;
    lng: number;
}

export type PreviewKind =
    | 'photo'
    | 'document'
    | 'video'
    | 'audio'
    | 'text'
    | 'code'
    | 'notebook'
    | 'markdown'
    | 'rtf'
    | 'word'
    | 'sheet'
    | 'slides';

export interface PreviewFile {
    url?: string;
    blob?: Blob;
    label?: string;
    location?: PreviewLocation;
    type?: PreviewKind;
}

export interface ResolvedPreviewFile extends PreviewFile {
    src: string;
    isObjectUrl: boolean;
    revoke?: boolean;
    pdf?: PDFDocumentProxy;
    error?: boolean;
}

export interface PreviewActions {
    itemBinding?: DialogItemBinding;
    onRemove?: (file: PreviewFile) => void;
    removeDisabled?: boolean;
    hideOptions?: boolean;
}

export interface PreviewSource extends PreviewActions {
    files: PreviewFile[];
}

export interface PreviewBinding {
    key: string;
    owner?: string;
}

export interface PreviewActionsValue {
    open: (source: PreviewSource, binding?: PreviewBinding) => Promise<void>;
    publish: (binding: Required<PreviewBinding>, source: PreviewSource) => void;
    withdraw: (binding: Required<PreviewBinding>) => void;
    rekey: (fromKey: string, toKey: string) => void;
    close: () => void;
}

export interface PreviewContextValue extends PreviewActionsValue {
    isOpen: boolean;
}
