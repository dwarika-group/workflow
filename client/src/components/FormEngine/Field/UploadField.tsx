import { useRef } from 'react';
import type { ChangeEvent, ReactNode, WheelEvent } from 'react';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import type { FormFieldConfig } from '../FormEngine.types';
import { APP_SPACING } from 'config/theme';

export interface UploadFieldProps {
    field: FormFieldConfig;
    value: string[];
    uploading: boolean;
    error: string;
    disabled?: boolean;
    accept: string;
    icon: ReactNode;
    onAdd: (files: File[]) => void;
    onRemove: (url: string) => void;
    renderItem: (url: string, index: number, onRemove: () => void) => ReactNode;
}

export function UploadField({
    field,
    value,
    uploading,
    error,
    disabled = false,
    accept,
    icon,
    onAdd,
    onRemove,
    renderItem,
}: UploadFieldProps) {
    const inputRef = useRef<HTMLInputElement>(null);

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (files.length > 0) onAdd(files);
    };

    const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
        if (e.deltaY === 0) return;
        e.preventDefault();
        e.currentTarget.scrollLeft += e.deltaY;
    };

    return (
        <Box>
            <Stack
                direction="row"
                spacing={APP_SPACING}
                onWheel={handleWheel}
                sx={{ flexWrap: 'nowrap', overflowX: 'auto' }}
            >
                {value.map((url, index) => renderItem(url, index, () => onRemove(url)))}
                {!(field.max !== undefined && value.length >= field.max) && (
                    <Box
                        onClick={() => !disabled && !uploading && inputRef.current?.click()}
                        sx={{
                            width: 112,
                            height: 112,
                            borderRadius: 1,
                            cursor: disabled || uploading ? 'default' : 'pointer',
                            border: '1px dashed',
                            borderColor: error ? 'error.main' : 'divider',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 0.5,
                            px: 1,
                            bgcolor: 'action.hover',
                            flexShrink: 0,
                            opacity: disabled ? 0.6 : 1,
                        }}
                    >
                        {uploading ? <CircularProgress size={20} /> : icon}
                        <Typography variant="caption" sx={{ textAlign: 'center', color: 'text.secondary' }}>
                            {field.label}
                            {field.required && ' *'}
                        </Typography>
                    </Box>
                )}
            </Stack>
            <input type="file" accept={accept} multiple hidden ref={inputRef} onChange={handleChange} />
        </Box>
    );
}
