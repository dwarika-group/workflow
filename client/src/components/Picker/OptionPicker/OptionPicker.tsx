import { forwardRef } from 'react';
import type { ComponentProps, FocusEvent } from 'react';
import { Autocomplete, IconButton, TextField } from '@mui/material';
import { TooltipButton } from 'components';
import { useOptionPickerViewModel } from './OptionPicker.viewmodel';
import type { OptionPickerProps } from './OptionPicker.types';
import { renderPickerGroup } from '../PickerGroup';

type BtnProps = ComponentProps<typeof IconButton>;

const OptionsBtn = forwardRef<HTMLButtonElement, BtnProps>((props, ref) => (
    <TooltipButton ref={ref} label="Options" {...props} />
));

const slots = { popupIndicator: OptionsBtn } as const;

export function OptionPicker<T extends string | number = string>({
    options,
    value,
    onChange,
    label,
    placeholder,
    shrinkLabel,
    required,
    error,
    helperText,
    disabled,
    fullWidth,
    sx,
    renderOption,
    groupBy,
    getOptionDisabled,
}: OptionPickerProps<T>) {
    const { open, setOpen } = useOptionPickerViewModel();
    const selected = options.find((o) => o.value === value) ?? null;

    return (
        <Autocomplete
            open={open}
            onOpen={() => setOpen(true)}
            onClose={() => setOpen(false)}
            fullWidth={fullWidth}
            disableClearable
            disabled={disabled}
            selectOnFocus={false}
            sx={[
                {
                    '& input': {
                        caretColor: 'transparent',
                        cursor: 'default',
                        userSelect: 'none',
                    },
                },
                ...(sx ? (Array.isArray(sx) ? sx : [sx]) : []),
            ]}
            options={options as { label: string; value: T }[]}
            getOptionLabel={(o) => o.label}
            value={selected as { label: string; value: T }}
            isOptionEqualToValue={(a, b) => a.value === b.value}
            onChange={(_, newValue) => {
                if (newValue) onChange(newValue.value);
            }}
            groupBy={groupBy}
            getOptionDisabled={getOptionDisabled}
            renderGroup={groupBy ? renderPickerGroup : undefined}
            slots={slots}
            renderOption={
                renderOption
                    ? (props, option) => {
                          const { key, ...rest } = props;
                          return (
                              <li key={key} {...rest}>
                                  {renderOption(option)}
                              </li>
                          );
                      }
                    : undefined
            }
            renderInput={(params) => (
                <TextField
                    {...params}
                    required={required}
                    label={label}
                    placeholder={placeholder ?? `Select ${label.toLowerCase()}…`}
                    error={error}
                    helperText={helperText}
                    slotProps={{
                        ...params.slotProps,
                        inputLabel: { ...params.slotProps.inputLabel, shrink: shrinkLabel },
                        htmlInput: {
                            ...(params.slotProps?.htmlInput as object),
                            readOnly: true,
                            onFocus: (event: FocusEvent<HTMLInputElement>) => {
                                (
                                    params.slotProps?.htmlInput as
                                        { onFocus?: (e: FocusEvent<HTMLInputElement>) => void } | undefined
                                )?.onFocus?.(event);
                                const input = event.target;
                                requestAnimationFrame(() => {
                                    input.setSelectionRange(0, 0);
                                });
                            },
                        },
                    }}
                />
            )}
        />
    );
}
