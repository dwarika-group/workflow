import Box from '@mui/material/Box';
import type { KeyboardEvent, RefObject, WheelEvent } from 'react';
import type { SxProps, Theme } from '@mui/material/styles';
import { mutedInputPlaceholder } from 'config/theme';

interface PlainTextEditorProps {
    content: string;
    focused?: boolean;
    readOnly?: boolean;
    maxLength?: number;
    placeholder?: string;
    editingPlaceholder?: string;
    placeholderAlign?: 'start' | 'center';
    textareaRef?: RefObject<HTMLTextAreaElement | null>;
    onChange?: (value: string) => void;
    onEnterEdit?: () => void;
    onFocus?: () => void;
    onBlur?: () => void;
    onWheel?: (event: WheelEvent<Element>) => void;
    sx?: SxProps<Theme>;
}

const textSx = {
    p: 1.5,
    minHeight: '100%',
    width: '100%',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
    fontSize: '0.875rem',
    lineHeight: 1.7,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
} as const;

export default function PlainTextEditor({
    content,
    focused = false,
    readOnly = false,
    maxLength,
    placeholder,
    editingPlaceholder,
    placeholderAlign = 'start',
    textareaRef,
    onChange,
    onEnterEdit,
    onFocus,
    onBlur,
    onWheel,
    sx,
}: PlainTextEditorProps) {
    const handleEditKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        event.currentTarget.blur();
    };

    if (focused && !readOnly) {
        return (
            <Box
                component="textarea"
                aria-label="Remarks"
                ref={textareaRef}
                value={content}
                maxLength={maxLength}
                onChange={(event) => onChange?.(event.target.value)}
                onKeyDown={handleEditKeyDown}
                onFocus={onFocus}
                onBlur={onBlur}
                onWheel={onWheel}
                placeholder={editingPlaceholder ?? placeholder}
                sx={[
                    textSx,
                    (theme) => ({
                        border: 'none',
                        outline: 'none',
                        resize: 'none',
                        background: 'transparent',
                        display: 'block',
                        color: 'inherit',
                        height: '100%',
                        '&::placeholder': mutedInputPlaceholder(theme),
                    }),
                    ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
                ]}
            />
        );
    }

    return (
        <Box
            role={readOnly ? undefined : 'button'}
            tabIndex={readOnly ? undefined : 0}
            aria-label={readOnly ? undefined : 'Edit remarks'}
            onClick={readOnly ? undefined : onEnterEdit}
            onKeyDown={
                readOnly
                    ? undefined
                    : (event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              onEnterEdit?.();
                          }
                      }
            }
            onWheel={onWheel}
            sx={[textSx, { cursor: readOnly ? 'default' : 'text' }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}
        >
            {content ||
                (placeholder && (
                    <Box
                        sx={{
                            color: 'action.disabled',
                            ...(placeholderAlign === 'center'
                                ? {
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      width: '100%',
                                      height: '100%',
                                      minHeight: 'inherit',
                                  }
                                : {}),
                        }}
                    >
                        {placeholder}
                    </Box>
                ))}
        </Box>
    );
}
