import { useRef } from 'react';
import { InputAdornment, TextField } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircleTwoTone';
import ContentCopyIcon from '@mui/icons-material/ContentCopyTwoTone';
import { TooltipButton } from 'components/TooltipButton/TooltipButton';

export function CopyButton({
    field,
    copied,
    disabled,
    onClick,
}: {
    field: string;
    copied: boolean;
    disabled?: boolean;
    onClick: () => void;
}) {
    return (
        <TooltipButton
            label={copied ? 'Copied' : 'Copy'}
            aria-label={copied ? `Copied ${field}` : `Copy ${field}`}
            disabled={disabled || copied}
            onClick={onClick}
        >
            {copied ? <CheckCircleIcon fontSize="inherit" /> : <ContentCopyIcon fontSize="inherit" />}
        </TooltipButton>
    );
}

export function CopyField({
    label,
    value,
    copyValue = value,
    copied,
    copy,
}: {
    label: string;
    value: string;
    copyValue?: string;
    copied: boolean;
    copy: (value: string, field: string) => void;
}) {
    const inputRef = useRef<HTMLInputElement>(null);
    const scrollLeftRef = useRef(0);

    return (
        <TextField
            fullWidth
            label={label}
            value={value}
            inputRef={inputRef}
            onBlur={() => {
                const input = inputRef.current;
                const scrollLeft = scrollLeftRef.current;
                if (input) requestAnimationFrame(() => (input.scrollLeft = scrollLeft));
            }}
            slotProps={{
                input: {
                    readOnly: true,
                    endAdornment: (
                        <InputAdornment position="end" sx={{ mr: -0.6 }}>
                            <CopyButton field={label} copied={copied} onClick={() => copy(copyValue, label)} />
                        </InputAdornment>
                    ),
                },
                htmlInput: {
                    onScroll: (e: React.UIEvent<HTMLInputElement>) => {
                        scrollLeftRef.current = e.currentTarget.scrollLeft;
                    },
                },
            }}
        />
    );
}
