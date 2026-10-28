import { Autocomplete, Box, Divider, TextField } from '@mui/material';
import { usePhoneNumberPickerViewModel } from './PhoneNumberPicker.viewmodel';
import type { PhoneNumberPickerProps } from './PhoneNumberPicker.types';

export function PhoneNumberPicker({
    countryCode,
    onCountryChange,
    phone,
    onPhoneChange,
    label = 'Phone Number',
    placeholder = 'eg. 1234567890',
    disabled,
    error,
    helperText,
    required,
    maxLength = 15,
    inputRef,
    onKeyDown,
    endAdornment,
}: PhoneNumberPickerProps) {
    const { open, setOpen, options, selected } = usePhoneNumberPickerViewModel(countryCode, onCountryChange, disabled);
    const codeWidth = `${(selected?.code.length ?? 3) + 1}ch`;

    return (
        <TextField
            inputRef={inputRef}
            fullWidth
            required={required}
            label={label}
            placeholder={placeholder}
            variant="outlined"
            type="tel"
            value={phone}
            disabled={disabled}
            error={error}
            helperText={helperText}
            onChange={(e) => onPhoneChange(e.target.value.replace(/\D/g, '').slice(0, maxLength))}
            onKeyDown={onKeyDown}
            slotProps={{
                htmlInput: { inputMode: 'numeric', pattern: '[0-9]*' },
                input: {
                    startAdornment: (
                        <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                            <Autocomplete
                                open={open}
                                onOpen={() => setOpen(true)}
                                onClose={() => setOpen(false)}
                                disabled={disabled}
                                forcePopupIcon={false}
                                selectOnFocus={false}
                                options={options}
                                getOptionLabel={(o) => o.code}
                                value={selected}
                                inputValue={selected?.code ?? ''}
                                onInputChange={() => {}}
                                isOptionEqualToValue={(a, b) => a.code === b.code}
                                onChange={(_, newValue) => {
                                    if (newValue) onCountryChange(newValue.code);
                                }}
                                slotProps={{
                                    popper: {
                                        sx: (theme) => ({ width: '83px !important', zIndex: theme.zIndex.tooltip + 2 }),
                                    },
                                }}
                                sx={{
                                    width: codeWidth,
                                    transition: 'width 0.15s ease',
                                    '& .MuiAutocomplete-clearIndicator': { display: 'none' },
                                    '& .MuiInput-root': { p: '0 !important' },
                                    '& .MuiInput-root:before, & .MuiInput-root:after': { display: 'none' },
                                    '& input': {
                                        p: 0,
                                        caretColor: 'transparent',
                                        cursor: 'default',
                                        userSelect: 'none',
                                    },
                                }}
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        variant="standard"
                                        disabled={disabled}
                                        slotProps={{
                                            ...params.slotProps,
                                            htmlInput: { ...(params.slotProps?.htmlInput as object), readOnly: true },
                                        }}
                                    />
                                )}
                            />
                            <Divider orientation="vertical" flexItem sx={{ ml: 0.5, mr: 1.5, my: 0.5 }} />
                        </Box>
                    ),
                    endAdornment,
                },
            }}
        />
    );
}
