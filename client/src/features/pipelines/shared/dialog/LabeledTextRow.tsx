import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { InputAdornment, Stack, TextField } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { TooltipButton } from 'components';
import { APP_SPACING } from 'config/theme';

interface LabeledTextRowProps {
    index: number;
    label: string;
    value: string;
    labelPlaceholder: string;
    valueLabel: string;
    valuePlaceholder: string;
    labelMaxLength: number;
    valueMaxLength: number;
    disabled?: boolean;
    canRemove: boolean;
    labelError: boolean;
    labelMessage: string | null;
    valueError: boolean;
    valueMessage: string | null;
    onLabelChange: (value: string) => void;
    onValueChange: (value: string) => void;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>, index: number) => void;
    onRemove: (index: number) => void;
    setInputRef: (index: number, el: HTMLInputElement | null) => void;
}

export default function LabeledTextRow({
    index,
    label,
    value,
    labelPlaceholder,
    valueLabel,
    valuePlaceholder,
    labelMaxLength,
    valueMaxLength,
    disabled,
    canRemove,
    labelError,
    labelMessage,
    valueError,
    valueMessage,
    onLabelChange,
    onValueChange,
    onKeyDown,
    onRemove,
    setInputRef,
}: LabeledTextRowProps) {
    const valueInputRef = useRef<HTMLInputElement | null>(null);
    const scrollLeftRef = useRef(0);

    return (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING} sx={{ alignItems: 'flex-start' }}>
            <TextField
                label={`Label ${index + 1}`}
                placeholder={labelPlaceholder}
                disabled={disabled}
                error={labelError}
                helperText={labelMessage ?? ''}
                sx={{ width: { xs: '100%', sm: 112 }, flexShrink: { sm: 0 } }}
                value={label}
                onChange={(e) => onLabelChange(e.target.value)}
                onKeyDown={(e) => onKeyDown(e, index)}
                slotProps={{ htmlInput: { maxLength: labelMaxLength } }}
            />
            <TextField
                label={`${valueLabel} ${index + 1}`}
                placeholder={valuePlaceholder}
                disabled={disabled}
                error={valueError}
                fullWidth
                value={value}
                inputRef={(el) => {
                    setInputRef(index, el);
                    valueInputRef.current = el;
                }}
                onChange={(e) => onValueChange(e.target.value)}
                onKeyDown={(e) => onKeyDown(e, index)}
                onBlur={() => {
                    const input = valueInputRef.current;
                    const scrollLeft = scrollLeftRef.current;
                    if (input) requestAnimationFrame(() => (input.scrollLeft = scrollLeft));
                }}
                helperText={valueMessage ?? ''}
                slotProps={{
                    htmlInput: {
                        maxLength: valueMaxLength,
                        onScroll: (e: React.UIEvent<HTMLInputElement>) => {
                            scrollLeftRef.current = e.currentTarget.scrollLeft;
                        },
                    },
                    input: {
                        endAdornment: !disabled && (
                            <InputAdornment position="end" sx={{ mr: -0.6 }}>
                                <TooltipButton
                                    label="Remove"
                                    disabled={!canRemove}
                                    color="error"
                                    onClick={() => onRemove(index)}
                                    onMouseDown={(e) => e.preventDefault()}
                                >
                                    <DeleteIcon fontSize="inherit" />
                                </TooltipButton>
                            </InputAdornment>
                        ),
                    },
                }}
            />
        </Stack>
    );
}
