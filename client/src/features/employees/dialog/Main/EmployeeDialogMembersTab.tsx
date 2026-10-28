import { Box, InputAdornment, TextField } from '@mui/material';
import type { KeyboardEvent } from 'react';
import DeleteDocIcon from '@mui/icons-material/DeleteTwoTone';
import dayjs from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import {
    TooltipButton,
    OptionPicker,
    NationalityPicker,
    PhoneNumberPicker,
    DatePicker,
    ContentDialogRowList,
} from 'components';
import type { MemberEntry } from 'providers/EmployeeProvider';
import { fieldErrorProps } from 'utils/fieldErrors';
import {
    GENDER_OPTIONS,
    BLOOD_GROUP_OPTIONS,
    QUALIFICATION_OPTIONS,
    RELIGION_OPTIONS,
    MEMBER_TYPE_OPTIONS,
    MEMBER_LIST_MAX_HEIGHT,
    memberPhoneInvalid,
    memberEmailInvalid,
} from './EmployeeDialog.model';
import type { EmployeeDialogViewModel } from './EmployeeDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

function MemberRowFields({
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
    value: MemberEntry;
    onChange: (next: MemberEntry) => void;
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
    const nameError = !!error && !value.name.trim();
    const genderError = !!error && !value.gender;
    const bloodGroupError = !!error && !value.blood_group;
    const qualificationError = !!error && !value.qualification;
    const nationalityError = !!error && !value.nationality;
    const religionError = !!error && !value.religion;
    const birthDateError = !!error && !value.birth_date.trim();
    const anniversaryDateError = !!error && value.type === 'SPOUSE' && !value.anniversary_date.trim();
    const emailMissing = !value.email.trim();
    const emailError = !!error && (emailMissing || memberEmailInvalid(value));
    const emailHelperText =
        serverErrors?.email ??
        (!emailError ? '' : emailMissing ? 'Please enter an email address.' : 'Enter a valid email address.');
    const phoneCodeMissing = !value.phone_code.trim();
    const phoneMissing = !value.phone.trim();
    const phoneError = !!error && (phoneCodeMissing || phoneMissing || memberPhoneInvalid(value));
    const phoneServerError = serverErrors?.phone_code ?? serverErrors?.phone;
    const phoneHelperText =
        phoneServerError ??
        (!phoneError
            ? ''
            : phoneCodeMissing
              ? 'Please select a country code.'
              : phoneMissing
                ? 'Please enter a phone number.'
                : 'Enter a valid phone number.');

    return (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: APP_SPACING, flex: 1 }}>
            <OptionPicker
                disabled={disabled}
                options={MEMBER_TYPE_OPTIONS}
                value={value.type}
                onChange={(v) => {
                    const type = v as typeof value.type;
                    const gender = value.gender || (type === 'FATHER' ? 'MALE' : type === 'MOTHER' ? 'FEMALE' : '');
                    onChange({ ...value, type, gender });
                }}
                label={`Relation ${n}`}
                required={!disabled}
                {...fieldErrorProps(serverErrors, 'type', typeError, 'Please select a relation.')}
            />
            <TextField
                label={`Name ${n}`}
                required={!disabled}
                placeholder="eg. Jane Doe"
                value={value.name}
                disabled={disabled}
                {...fieldErrorProps(serverErrors, 'name', nameError, 'Please enter a name.')}
                inputRef={inputRef}
                slotProps={{ htmlInput: { maxLength: 100 } }}
                onChange={(e) => onChange({ ...value, name: e.target.value })}
                onKeyDown={onKeyDown}
            />
            <OptionPicker
                disabled={disabled}
                options={GENDER_OPTIONS}
                value={value.gender}
                onChange={(v) => onChange({ ...value, gender: v as typeof value.gender })}
                label={`Gender ${n}`}
                required={!disabled}
                {...fieldErrorProps(serverErrors, 'gender', genderError, 'Please select a gender.')}
            />
            <OptionPicker
                disabled={disabled}
                options={BLOOD_GROUP_OPTIONS}
                value={value.blood_group}
                onChange={(v) => onChange({ ...value, blood_group: v as typeof value.blood_group })}
                label={`Blood Group ${n}`}
                required={!disabled}
                {...fieldErrorProps(serverErrors, 'blood_group', bloodGroupError, 'Please select a blood group.')}
            />
            <OptionPicker
                disabled={disabled}
                options={QUALIFICATION_OPTIONS}
                value={value.qualification}
                onChange={(v) => onChange({ ...value, qualification: v as typeof value.qualification })}
                label={`Qualification ${n}`}
                required={!disabled}
                {...fieldErrorProps(
                    serverErrors,
                    'qualification',
                    qualificationError,
                    'Please select a qualification.',
                )}
            />
            <NationalityPicker
                disabled={disabled}
                value={value.nationality}
                onChange={(v) => onChange({ ...value, nationality: v })}
                label={`Nationality ${n}`}
                required={!disabled}
                {...fieldErrorProps(serverErrors, 'nationality', nationalityError, 'Please select a nationality.')}
            />
            <OptionPicker
                disabled={disabled}
                options={RELIGION_OPTIONS}
                value={value.religion}
                onChange={(v) => onChange({ ...value, religion: v as typeof value.religion })}
                label={`Religion ${n}`}
                required={!disabled}
                {...fieldErrorProps(serverErrors, 'religion', religionError, 'Please select a religion.')}
            />
            <DatePicker
                label={`Date of Birth ${n}`}
                disabled={disabled}
                sx={{ width: '100%' }}
                maxDate={dayjs()}
                value={value.birth_date ? dayjs(value.birth_date) : null}
                onChange={(v: Dayjs | null) =>
                    onChange({ ...value, birth_date: v?.isValid() ? v.format('YYYY-MM-DD') : '' })
                }
                slotProps={{
                    textField: {
                        required: !disabled,
                        ...fieldErrorProps(
                            serverErrors,
                            'birth_date',
                            birthDateError,
                            'Please select a date of birth.',
                        ),
                    },
                }}
            />
            {value.type === 'SPOUSE' && (
                <DatePicker
                    label="Anniversary"
                    disabled={disabled}
                    sx={{ width: '100%' }}
                    maxDate={dayjs()}
                    value={value.anniversary_date ? dayjs(value.anniversary_date) : null}
                    onChange={(v: Dayjs | null) =>
                        onChange({ ...value, anniversary_date: v?.isValid() ? v.format('YYYY-MM-DD') : '' })
                    }
                    slotProps={{
                        textField: {
                            required: !disabled,
                            ...fieldErrorProps(
                                serverErrors,
                                'anniversary_date',
                                anniversaryDateError,
                                'Please select an anniversary date.',
                            ),
                        },
                    }}
                />
            )}
            <PhoneNumberPicker
                disabled={disabled}
                required={!disabled}
                countryCode={value.phone_code}
                onCountryChange={(v) => onChange({ ...value, phone_code: v })}
                phone={value.phone}
                onPhoneChange={(v) => onChange({ ...value, phone: v })}
                label={`Phone Number ${n}`}
                error={phoneError || !!phoneServerError}
                helperText={phoneHelperText}
                onKeyDown={onKeyDown}
            />
            <TextField
                label={`Email Address ${n}`}
                required={!disabled}
                placeholder="eg. jane.doe@example.com"
                type="email"
                value={value.email}
                disabled={disabled}
                error={emailError || !!serverErrors?.email}
                helperText={emailHelperText}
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
                onChange={(e) => onChange({ ...value, email: e.target.value })}
                onKeyDown={onKeyDown}
            />
        </Box>
    );
}

export function EmployeeDialogMembersTab({ vm }: { vm: EmployeeDialogViewModel }) {
    const { isView, membersRowsApi, rowServerErrors, clearRowServerError, handleMemberRowRemove } = vm;

    return (
        <Box>
            <ContentDialogRowList
                rows={membersRowsApi.rows}
                scrollRef={membersRowsApi.scrollRef}
                innerRef={membersRowsApi.innerRef}
                maxHeight={MEMBER_LIST_MAX_HEIGHT}
                snapRows
                emptyText="No family members"
                renderRow={(entry, index) => (
                    <MemberRowFields
                        value={entry}
                        onChange={(next) => {
                            membersRowsApi.setRowAt(index, next);
                            if (membersRowsApi.rowErrors[index]) {
                                membersRowsApi.setRowErrors((prev) => prev.map((e, i) => (i === index ? false : e)));
                            }
                            clearRowServerError('members', index);
                        }}
                        onRemove={() => handleMemberRowRemove(index)}
                        removeDisabled={isView}
                        disabled={isView}
                        index={index}
                        error={membersRowsApi.rowErrors[index]}
                        serverErrors={rowServerErrors.members?.[index]}
                        onKeyDown={(e) => membersRowsApi.handleRowKeyDown(e, index)}
                        inputRef={(el) => {
                            membersRowsApi.inputRefs.current[index] = el;
                        }}
                    />
                )}
            />
        </Box>
    );
}
