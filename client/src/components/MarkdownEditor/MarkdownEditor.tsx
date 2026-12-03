import { useMemo } from 'react';
import type { KeyboardEvent } from 'react';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { INPUT_HINT_COLOR } from 'config/theme';
import MarkdownBody from './MarkdownBody';
import { createMarkdownComponents } from './markdownComponents';
import { continueList, markdownSx } from './MarkdownEditor.model';
import type { MarkdownEditorProps } from './MarkdownEditor.types';

const textareaResetSx = {
    border: 'none',
    outline: 'none',
    resize: 'none',
    background: 'transparent',
    display: 'block',
    color: 'inherit',
    boxSizing: 'border-box',
    width: '100%',
    height: '100%',
} as const;

const centeredPlaceholderSx = {
    width: '100%',
    height: '100%',
    minHeight: 'inherit',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: INPUT_HINT_COLOR,
} as const;

const withHardBreaks = (text: string): string => text.replace(/([^\n])\n(?!\n)/g, '$1  \n');

export default function MarkdownEditor({
    content,
    sx,
    placeholder,
    editingPlaceholder,
    placeholderAlign = 'start',
    readOnly = false,
    focused = false,
    onChange,
    onEnterEdit,
    onFocus,
    onBlur,
    onKeyDown,
    onWheel,
    textareaRef,
    alignment,
    preserveLineBreaks = false,
}: MarkdownEditorProps) {
    const theme = useTheme();
    const components = useMemo(() => createMarkdownComponents(theme), [theme]);

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            e.currentTarget.blur();
        } else if (e.key === 'Enter') {
            const ta = e.currentTarget;
            const result = continueList(ta.value, ta.selectionStart);
            if (result) {
                e.preventDefault();
                onChange?.(result.value);
                setTimeout(() => {
                    ta.selectionStart = ta.selectionEnd = result.cursor;
                }, 0);
            }
        }
        onKeyDown?.(e);
    };

    if (!readOnly && focused) {
        return (
            <Box
                component="textarea"
                ref={textareaRef}
                value={content}
                dir={alignment === 'right' ? 'rtl' : 'ltr'}
                onChange={(e) => onChange?.(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={onFocus}
                onBlur={onBlur}
                onWheel={onWheel}
                placeholder={editingPlaceholder ?? placeholder}
                sx={{
                    ...markdownSx,
                    ...textareaResetSx,
                    textAlign: alignment,
                    direction: alignment === 'right' ? 'rtl' : 'ltr',
                    ...sx,
                }}
            />
        );
    }

    return (
        <Box
            onClick={!readOnly ? onEnterEdit : undefined}
            onWheel={onWheel}
            dir={alignment === 'right' ? 'rtl' : 'ltr'}
            sx={{
                ...markdownSx,
                width: '100%',
                boxSizing: 'border-box',
                overflowWrap: 'break-word',
                textAlign: alignment,
                direction: alignment === 'right' ? 'rtl' : 'ltr',
                ...(readOnly && { cursor: 'default' }),
                ...sx,
            }}
        >
            {content ? (
                <MarkdownBody
                    markdown={preserveLineBreaks ? withHardBreaks(content) : content}
                    components={components}
                />
            ) : placeholder ? (
                placeholderAlign === 'center' ? (
                    <Box sx={centeredPlaceholderSx}>{placeholder}</Box>
                ) : (
                    <Box sx={{ color: INPUT_HINT_COLOR }}>{placeholder}</Box>
                )
            ) : null}
        </Box>
    );
}
