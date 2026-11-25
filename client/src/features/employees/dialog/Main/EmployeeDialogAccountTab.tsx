import { Box, InputAdornment, TextField } from '@mui/material';
import type { KeyboardEvent } from 'react';
import DeleteDocIcon from '@mui/icons-material/DeleteTwoTone';
import { TooltipButton, OptionPicker, ContentDialogRowList } from 'components';
import type { AccountEntry } from 'providers/EmployeeProvider';
import { fieldErrorProps } from 'utils/fieldErrors';
import { ACCOUNT_TYPE_OPTIONS, ACCOUNT_LIST_MAX_HEIGHT } from './EmployeeDialog.model';
import type { EmployeeDialogViewModel } from './EmployeeDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

const IFSC_MAX_LENGTH = 50;

function AccountRowFields({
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
    value: AccountEntry;
    onChange: (next: AccountEntry) => void;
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

    const typeError = !!error && !value.account_type;
    const nameError = !!error && !value.account_name.trim();
    const bankError = !!error && !value.bank_name.trim();
    const branchNameError = !!error && !value.branch_name.trim();
    const cityError = !!error && !value.branch_city.trim();
    const accountNoBlankError = !!error && !value.account_no.trim();
    const ifscBlankError = !!error && !value.ifsc_no.trim();

    return (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: APP_SPACING, flex: 1 }}>
            <OptionPicker
                disabled={disabled}
                options={ACCOUNT_TYPE_OPTIONS}
                value={value.account_type}
                onChange={(v) => onChange({ ...value, account_type: v as typeof value.account_type })}
                label={`Account Type ${n}`}
                required={!disabled}
                {...fieldErrorProps(serverErrors, 'account_type', typeError, 'Please select an account type.')}
            />
            <TextField
                label={`Bank Name ${n}`}
                required={!disabled}
                placeholder="eg. Bank of Metropolis"
                value={value.bank_name}
                disabled={disabled}
                {...fieldErrorProps(serverErrors, 'bank_name', bankError, 'Please enter a bank name.')}
                inputRef={inputRef}
                slotProps={{ htmlInput: { maxLength: 100 } }}
                onChange={(e) => onChange({ ...value, bank_name: e.target.value })}
                onKeyDown={onKeyDown}
            />
            <TextField
                label={`Account Number ${n}`}
                required={!disabled}
                placeholder="eg. 123456789012"
                value={value.account_no}
                disabled={disabled}
                {...fieldErrorProps(serverErrors, 'account_no', accountNoBlankError, 'Please enter an account number.')}
                slotProps={{ htmlInput: { maxLength: 50 } }}
                onChange={(e) => onChange({ ...value, account_no: e.target.value })}
                onKeyDown={onKeyDown}
            />
            <TextField
                label={`Account Name ${n}`}
                required={!disabled}
                placeholder="eg. John Doe"
                value={value.account_name}
                disabled={disabled}
                {...fieldErrorProps(serverErrors, 'account_name', nameError, 'Please enter an account name.')}
                slotProps={{ htmlInput: { maxLength: 100 } }}
                onChange={(e) => onChange({ ...value, account_name: e.target.value })}
                onKeyDown={onKeyDown}
            />
            <TextField
                label={`Branch Name ${n}`}
                required={!disabled}
                placeholder="eg. MG Road Branch"
                value={value.branch_name}
                disabled={disabled}
                {...fieldErrorProps(serverErrors, 'branch_name', branchNameError, 'Please enter a branch name.')}
                slotProps={{ htmlInput: { maxLength: 100 } }}
                onChange={(e) => onChange({ ...value, branch_name: e.target.value })}
                onKeyDown={onKeyDown}
            />
            <TextField
                label={`IFSC Code ${n}`}
                required={!disabled}
                placeholder="eg. ABCD0123456"
                value={value.ifsc_no}
                disabled={disabled}
                {...fieldErrorProps(serverErrors, 'ifsc_no', ifscBlankError, 'Please enter an IFSC code.')}
                slotProps={{ htmlInput: { maxLength: IFSC_MAX_LENGTH } }}
                onChange={(e) =>
                    onChange({ ...value, ifsc_no: e.target.value.toUpperCase().slice(0, IFSC_MAX_LENGTH) })
                }
                onKeyDown={onKeyDown}
            />
            <TextField
                label={`Branch City ${n}`}
                required={!disabled}
                placeholder="eg. Metropolis"
                value={value.branch_city}
                disabled={disabled}
                {...fieldErrorProps(serverErrors, 'branch_city', cityError, 'Please enter a branch city.')}
                sx={{ gridColumn: { xs: '1', sm: 'span 2' } }}
                slotProps={{
                    htmlInput: { maxLength: 100 },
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
                onChange={(e) => onChange({ ...value, branch_city: e.target.value })}
                onKeyDown={onKeyDown}
            />
        </Box>
    );
}

export function EmployeeDialogAccountTab({ vm }: { vm: EmployeeDialogViewModel }) {
    const { isView, accountsRowsApi, rowServerErrors, clearRowServerError, handleAccountRowRemove } = vm;

    return (
        <Box>
            <ContentDialogRowList
                rows={accountsRowsApi.rows}
                scrollRef={accountsRowsApi.scrollRef}
                innerRef={accountsRowsApi.innerRef}
                maxHeight={ACCOUNT_LIST_MAX_HEIGHT}
                snapRows
                emptyText="No bank accounts"
                renderRow={(entry, index) => (
                    <AccountRowFields
                        value={entry}
                        onChange={(next) => {
                            accountsRowsApi.setRowAt(index, next);
                            if (accountsRowsApi.rowErrors[index]) {
                                accountsRowsApi.setRowErrors((prev) => prev.map((e, i) => (i === index ? false : e)));
                            }
                            clearRowServerError('account', index);
                        }}
                        onRemove={() => handleAccountRowRemove(index)}
                        removeDisabled={isView}
                        disabled={isView}
                        index={index}
                        error={accountsRowsApi.rowErrors[index]}
                        serverErrors={rowServerErrors.account?.[index]}
                        onKeyDown={(e) => accountsRowsApi.handleRowKeyDown(e, index)}
                        inputRef={(el) => {
                            accountsRowsApi.inputRefs.current[index] = el;
                        }}
                    />
                )}
            />
        </Box>
    );
}
