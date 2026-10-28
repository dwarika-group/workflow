import { Box, InputAdornment, TextField } from '@mui/material';
import type { KeyboardEvent } from 'react';
import DeleteDocIcon from '@mui/icons-material/DeleteTwoTone';
import { TooltipButton, OptionPicker, ContentDialogRowList } from 'components';
import type { AddressEntry } from 'providers/EmployeeProvider';
import { fieldErrorProps } from 'utils/fieldErrors';
import { ADDRESS_TYPE_OPTIONS, ADDRESS_LIST_MAX_HEIGHT } from './EmployeeDialog.model';
import type { EmployeeDialogViewModel } from './EmployeeDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

function AddressRowFields({
    value,
    onChange,
    onRemove,
    removeDisabled,
    disabled,
    index,
    error,
    serverErrors,
    onKeyDown,
    inputRef,
}: {
    value: AddressEntry;
    onChange: (next: AddressEntry) => void;
    onRemove: () => void;
    removeDisabled: boolean;
    disabled: boolean;
    index: number;
    error?: boolean;
    serverErrors?: Record<string, string>;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
    inputRef: (el: HTMLInputElement | null) => void;
}) {
    const n = index + 1;
    const typeError = !!error && !value.type;
    const addressError = !!error && !value.address.trim();

    return (
        <Box sx={{ display: 'flex', gap: APP_SPACING, flex: 1 }}>
            <Box sx={{ width: 112, flexShrink: 0 }}>
                <OptionPicker
                    disabled={disabled}
                    options={ADDRESS_TYPE_OPTIONS}
                    value={value.type}
                    onChange={(v) => onChange({ ...value, type: v as typeof value.type })}
                    label={`Type ${n}`}
                    required={!disabled}
                    {...fieldErrorProps(serverErrors, 'type', typeError, 'Required.')}
                />
            </Box>
            <TextField
                label={`Address ${n}`}
                required={!disabled}
                placeholder="eg. 123 MG Road, Metropolis"
                value={value.address}
                disabled={disabled}
                inputRef={inputRef}
                {...fieldErrorProps(serverErrors, 'address', addressError, 'Please enter an address.')}
                sx={{ flex: 1 }}
                slotProps={{
                    htmlInput: { maxLength: 250 },
                    input: {
                        endAdornment: !disabled && (
                            <InputAdornment position="end" sx={{ mr: -0.6 }}>
                                <TooltipButton
                                    label="Remove"
                                    color="error"
                                    disabled={removeDisabled}
                                    onClick={onRemove}
                                >
                                    <DeleteDocIcon fontSize="inherit" />
                                </TooltipButton>
                            </InputAdornment>
                        ),
                    },
                }}
                onChange={(e) => onChange({ ...value, address: e.target.value })}
                onKeyDown={onKeyDown}
            />
        </Box>
    );
}

export function EmployeeDialogAddressTab({ vm }: { vm: EmployeeDialogViewModel }) {
    const { isView, addressesRowsApi, rowServerErrors, clearRowServerError, handleAddressRowRemove } = vm;

    return (
        <Box>
            <ContentDialogRowList
                rows={addressesRowsApi.rows}
                scrollRef={addressesRowsApi.scrollRef}
                innerRef={addressesRowsApi.innerRef}
                maxHeight={ADDRESS_LIST_MAX_HEIGHT}
                emptyText="No addresses"
                renderRow={(entry, index) => (
                    <AddressRowFields
                        value={entry}
                        onChange={(next) => {
                            addressesRowsApi.setRowAt(index, next);
                            if (addressesRowsApi.rowErrors[index]) {
                                addressesRowsApi.setRowErrors((prev) => prev.map((e, i) => (i === index ? false : e)));
                            }
                            clearRowServerError('address', index);
                        }}
                        onRemove={() => handleAddressRowRemove(index)}
                        removeDisabled={isView}
                        disabled={isView}
                        index={index}
                        error={addressesRowsApi.rowErrors[index]}
                        serverErrors={rowServerErrors.address?.[index]}
                        onKeyDown={(e) => addressesRowsApi.handleRowKeyDown(e, index)}
                        inputRef={(el) => {
                            addressesRowsApi.inputRefs.current[index] = el;
                        }}
                    />
                )}
            />
        </Box>
    );
}
