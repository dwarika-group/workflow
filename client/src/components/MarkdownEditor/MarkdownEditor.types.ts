import type { KeyboardEvent, RefObject, WheelEvent } from 'react';
import type { SxProps, Theme } from '@mui/material/styles';
import type { MarkdownTree } from './markdownPipeline';

export interface MarkdownEditorProps {
    content: string;
    sx?: SxProps<Theme>;
    placeholder?: string;
    editingPlaceholder?: string;
    placeholderAlign?: 'start' | 'center';
    preserveLineBreaks?: boolean;
    readOnly?: boolean;
    focused?: boolean;
    onChange?: (value: string) => void;
    onEnterEdit?: () => void;
    onFocus?: () => void;
    onBlur?: () => void;
    onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
    onWheel?: (e: WheelEvent<Element>) => void;
    textareaRef?: RefObject<HTMLTextAreaElement | null>;
    alignment?: 'left' | 'center' | 'right' | 'justify';
}

export interface MarkdownWorkerRequest {
    id: number;
    content: string;
}

export type MarkdownWorkerResponse = { id: number; tree: MarkdownTree } | { id: number; error: string };
