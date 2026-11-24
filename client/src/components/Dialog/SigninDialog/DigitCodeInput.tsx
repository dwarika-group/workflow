import { useEffect, useRef } from 'react';
import { Stack, TextField } from '@mui/material';
import { APP_SPACING } from 'config/theme';
import { OTP_BOX_SIZE } from './SigninDialog.model';

export function DigitCodeInput({
    label,
    value,
    onChange,
    onComplete,
    secret = true,
    disabled = false,
    autoFocus = false,
    error = false,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    onComplete?: (value: string) => void;
    secret?: boolean;
    disabled?: boolean;
    autoFocus?: boolean;
    error?: boolean;
}) {
    const inputs = useRef<Array<HTMLInputElement | null>>([]);
    useEffect(() => {
        if (!autoFocus || disabled) return;
        const timer = setTimeout(() => {
            if (inputs.current.some((input) => input?.value || input === document.activeElement)) return;
            inputs.current[0]?.focus();
        }, 100);
        return () => clearTimeout(timer);
    }, [autoFocus, disabled]);

    const update = (index: number, raw: string) => {
        const digits = raw.replace(/\D/g, '').slice(0, 4 - index);
        const nextDigits = value.padEnd(4, ' ').split('');
        if (digits)
            [...digits].forEach((digit, offset) => {
                nextDigits[index + offset] = digit;
            });
        else nextDigits[index] = ' ';
        const next = nextDigits.join('').trimEnd();
        onChange(next);
        if (digits) inputs.current[Math.min(index + digits.length, 3)]?.focus();
        if (/^\d{4}$/.test(next) && digits) onComplete?.(next);
    };

    return (
        <Stack direction="row" spacing={APP_SPACING} role="group" aria-label={label}>
            {Array.from({ length: 4 }, (_, index) => (
                <TextField
                    key={index}
                    type={secret ? 'password' : 'text'}
                    value={value[index]?.trim() || ''}
                    disabled={disabled}
                    error={error}
                    inputRef={(element) => {
                        inputs.current[index] = element;
                    }}
                    onChange={(event) => update(index, event.target.value)}
                    onFocus={(event) => event.target.select()}
                    onPaste={(event) => {
                        event.preventDefault();
                        update(index, event.clipboardData.getData('text'));
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Backspace' && !value[index]?.trim() && index > 0)
                            inputs.current[index - 1]?.focus();
                        if (event.key === 'Enter' && /^\d{4}$/.test(value)) {
                            event.preventDefault();
                            onComplete?.(value);
                        }
                    }}
                    sx={{ width: OTP_BOX_SIZE, '& input': { textAlign: 'center' } }}
                    slotProps={{
                        htmlInput: {
                            maxLength: 1,
                            inputMode: 'numeric',
                            pattern: '[0-9]*',
                            autoComplete: secret ? 'off' : 'one-time-code',
                            'aria-label': `${label} digit ${index + 1}`,
                        },
                    }}
                />
            ))}
        </Stack>
    );
}
