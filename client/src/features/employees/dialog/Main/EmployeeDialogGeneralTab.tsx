import { Box, CircularProgress, Divider, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import CameraIcon from '@mui/icons-material/CameraAltTwoTone';
import BadgeIcon from '@mui/icons-material/BadgeTwoTone';
import DeleteDocIcon from '@mui/icons-material/DeleteTwoTone';
import { LocalizationProvider, TimeField } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs, { TIMEZONE } from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import { EmployeeAvatar, TooltipButton, SectionLabel, SettingToggleRow } from 'components';
import { OptionPicker, PhoneNumberPicker, NationalityPicker, DatePicker } from 'components';
import type { Permission } from 'providers/AuthProvider';
import type { BloodGroup, MaritalStatus, Religion } from 'providers/EmployeeProvider';
import { PERMISSIONS } from 'providers/AuthProvider';
import {
    GENDER_OPTIONS,
    QUALIFICATION_OPTIONS,
    WORKING_HOURS_OPTIONS,
    LUNCH_DURATION_OPTIONS,
    PERMISSION_TYPE_OPTIONS,
    BLOOD_GROUP_OPTIONS,
    MARITAL_STATUS_OPTIONS,
    RELIGION_OPTIONS,
    MIN_NAME_CHARS,
    EMPLOYEE_SETTINGS,
    MODULE_ORDER,
    canPreviewIdCard,
} from './EmployeeDialog.model';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { EmployeeSettingKey } from './EmployeeDialog.model';
import type { EmployeeDialogViewModel } from './EmployeeDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export function EmployeeDialogGeneralTab({ vm }: { vm: EmployeeDialogViewModel }) {
    const {
        frozenEmployeeId,
        actingIsOwner,
        isView,
        form,
        set,
        errors,
        clearError,
        dupErrors,
        clearDupError,
        avatarPreviewLoading,
        idCardPreviewLoading,
        fileInputRef,
        hasPendingFile,
        handleAvatarChange,
        requestRemoveAvatar,
        openAvatarPreview,
        openIdCardPreview,
        toggleModule,
        setPermissionType,
        profileAvatarSrc,
    } = vm;

    const bindings: Record<EmployeeSettingKey, { checked: boolean; onChange: (checked: boolean) => void }> = {
        systemOwner: {
            checked: form.is_owner,
            onChange: (v) => {
                set('is_owner', v);
                if (v)
                    set(
                        'permissions',
                        MODULE_ORDER.map((module) => ({ module, type: 'WRITE' as const })),
                    );
            },
        },
        generateAttendance: {
            checked: form.setting_generate_attendance,
            onChange: (v) => set('setting_generate_attendance', v),
        },
        birthdayWish: { checked: form.setting_birthday_wish, onChange: (v) => set('setting_birthday_wish', v) },
        taskReminders: { checked: form.setting_task_reminders, onChange: (v) => set('setting_task_reminders', v) },
    };

    const hiddenPermissionTypePicker = (
        <Box sx={{ width: 112, flexShrink: 0, visibility: 'hidden' }} aria-hidden>
            <OptionPicker options={PERMISSION_TYPE_OPTIONS} value="READ" onChange={() => {}} label="Type" />
        </Box>
    );

    return (
        <Stack sx={{ gap: { xs: 1.5, sm: 3 } }} divider={<Divider sx={{ mx: { xs: -1.5, sm: -3 } }} />}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: APP_SPACING, flexWrap: 'wrap' }}>
                <Box
                    sx={{
                        position: 'relative',
                        display: 'inline-flex',
                        cursor: isView ? (form.avatar_url ? 'pointer' : 'default') : 'pointer',
                        flexShrink: 0,
                    }}
                    onClick={() => {
                        if (isView) {
                            openAvatarPreview();
                            return;
                        }
                        fileInputRef.current?.click();
                    }}
                >
                    <EmployeeAvatar
                        employeeId={frozenEmployeeId || undefined}
                        src={profileAvatarSrc}
                        sx={{
                            width: 64,
                            height: 64,
                            bgcolor: 'primary.main',
                            color: 'primary.contrastText',
                            fontWeight: 700,
                            fontSize: '1.4rem',
                        }}
                    />
                    {isView && avatarPreviewLoading && (
                        <Box
                            sx={{
                                position: 'absolute',
                                inset: 0,
                                borderRadius: '50%',
                                bgcolor: 'rgba(0, 0, 0, 0.4)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <CircularProgress size={20} sx={{ color: 'common.white' }} />
                        </Box>
                    )}
                    {!isView && (
                        <Box
                            sx={{
                                position: 'absolute',
                                bottom: 0,
                                left: 0,
                                bgcolor: 'background.paper',
                                borderRadius: '50%',
                                width: 22,
                                height: 22,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: 1,
                            }}
                        >
                            <CameraIcon sx={{ fontSize: 13 }} color="action" />
                        </Box>
                    )}
                </Box>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png"
                    hidden
                    onChange={handleAvatarChange}
                />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        Profile photo
                    </Typography>
                    {!isView && (
                        <Typography variant="caption" color="text.secondary">
                            Click the avatar to upload a photo
                        </Typography>
                    )}
                    {frozenEmployeeId && (
                        <Box sx={{ display: 'flex', ml: -1 }}>
                            {canPreviewIdCard(form) && (
                                <TooltipButton
                                    label="Preview ID"
                                    onClick={openIdCardPreview}
                                    disabled={idCardPreviewLoading}
                                >
                                    {idCardPreviewLoading ? (
                                        <CircularProgress size={18} />
                                    ) : (
                                        <BadgeIcon fontSize="inherit" />
                                    )}
                                </TooltipButton>
                            )}
                            {!isView && !hasPendingFile && form.avatar_url && (
                                <TooltipButton label="Remove" color="error" onClick={requestRemoveAvatar}>
                                    <DeleteDocIcon fontSize="inherit" />
                                </TooltipButton>
                            )}
                        </Box>
                    )}
                </Box>
            </Stack>

            <Box>
                <SectionLabel>Basic Information</SectionLabel>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: APP_SPACING }}>
                    <TextField
                        data-field="name"
                        required={!isView}
                        label="Full Name"
                        placeholder="eg. John Doe"
                        value={form.name}
                        {...fieldErrorProps(
                            dupErrors,
                            'name',
                            errors.name,
                            form.name.trim()
                                ? `Name must be at least ${MIN_NAME_CHARS} characters.`
                                : 'Please enter a name.',
                        )}
                        disabled={isView}
                        slotProps={{ htmlInput: { maxLength: 100 } }}
                        onChange={(e) => {
                            set('name', e.target.value);
                            clearError('name');
                            clearDupError('name');
                        }}
                    />
                    <TextField
                        data-field="designation"
                        required={!isView}
                        label="Designation"
                        placeholder="eg. Software Engineer"
                        value={form.designation}
                        {...fieldErrorProps(
                            dupErrors,
                            'designation',
                            errors.designation,
                            form.designation.trim()
                                ? `Designation must be at least ${MIN_NAME_CHARS} characters.`
                                : 'Please enter a designation.',
                        )}
                        disabled={isView}
                        slotProps={{ htmlInput: { maxLength: 100 } }}
                        onChange={(e) => {
                            set('designation', e.target.value);
                            clearError('designation');
                            clearDupError('designation');
                        }}
                    />
                    <Box data-field="gender">
                        <OptionPicker
                            disabled={isView}
                            options={GENDER_OPTIONS}
                            value={form.gender}
                            onChange={(v) => {
                                set('gender', v as typeof form.gender);
                                clearError('gender');
                                clearDupError('gender');
                            }}
                            label="Gender"
                            required={!isView}
                            {...fieldErrorProps(dupErrors, 'gender', errors.gender, 'Please select a gender.')}
                        />
                    </Box>
                    <Box data-field="blood_group">
                        <OptionPicker<BloodGroup | ''>
                            disabled={isView}
                            options={BLOOD_GROUP_OPTIONS}
                            value={form.blood_group}
                            onChange={(v) => {
                                set('blood_group', v as typeof form.blood_group);
                                clearError('blood_group');
                                clearDupError('blood_group');
                            }}
                            label="Blood Group"
                            required={!isView}
                            {...fieldErrorProps(
                                dupErrors,
                                'blood_group',
                                errors.blood_group,
                                'Please select a blood group.',
                            )}
                        />
                    </Box>
                    <Box data-field="qualification">
                        <OptionPicker
                            disabled={isView}
                            options={QUALIFICATION_OPTIONS}
                            value={form.qualification}
                            onChange={(v) => {
                                set('qualification', v as typeof form.qualification);
                                clearError('qualification');
                                clearDupError('qualification');
                            }}
                            label="Qualification"
                            required={!isView}
                            {...fieldErrorProps(
                                dupErrors,
                                'qualification',
                                errors.qualification,
                                'Please select a qualification.',
                            )}
                        />
                    </Box>
                    <TextField
                        data-field="department"
                        required={!isView}
                        label="Department"
                        placeholder="eg. Engineering"
                        value={form.department}
                        {...fieldErrorProps(
                            dupErrors,
                            'department',
                            errors.department,
                            form.department.trim()
                                ? `Department must be at least ${MIN_NAME_CHARS} characters.`
                                : 'Please enter a department.',
                        )}
                        disabled={isView}
                        slotProps={{ htmlInput: { maxLength: 100 } }}
                        onChange={(e) => {
                            set('department', e.target.value);
                            clearError('department');
                            clearDupError('department');
                        }}
                    />
                    <Box data-field="phone">
                        <PhoneNumberPicker
                            required={!isView}
                            disabled={isView}
                            countryCode={form.phone_code}
                            onCountryChange={(v) => {
                                set('phone_code', v);
                                clearError('phone');
                            }}
                            phone={form.phone}
                            onPhoneChange={(v) => {
                                set('phone', v);
                                clearError('phone');
                                clearDupError('phone');
                            }}
                            error={errors.phone || !!dupErrors.phone}
                            helperText={dupErrors.phone ?? (errors.phone ? 'Enter a valid phone number.' : '')}
                        />
                    </Box>
                    <TextField
                        data-field="email"
                        required={!isView}
                        label="Email Address"
                        placeholder="eg. john.doe@example.com"
                        type="email"
                        value={form.email}
                        disabled={isView}
                        error={errors.email || !!dupErrors.email}
                        helperText={
                            dupErrors.email ??
                            (errors.email
                                ? form.email.trim()
                                    ? 'Enter a valid email address.'
                                    : 'Please enter an email address.'
                                : '')
                        }
                        slotProps={{ htmlInput: { maxLength: 100 } }}
                        onChange={(e) => {
                            set('email', e.target.value);
                            clearError('email');
                            clearDupError('email');
                        }}
                    />
                </Box>
            </Box>

            <Box>
                <SectionLabel>Office Timings</SectionLabel>
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
                        gap: APP_SPACING,
                    }}
                >
                    <Box data-field="start_time">
                        <LocalizationProvider dateAdapter={AdapterDayjs}>
                            <TimeField
                                ampm={false}
                                label="Start Time"
                                value={form.start_time ? dayjs(`2000-01-01T${form.start_time}`) : null}
                                disabled={isView}
                                onChange={(v: Dayjs | null) => {
                                    set('start_time', v?.isValid() ? v.format('HH:mm') : '');
                                    clearError('start_time');
                                    clearDupError('start_time');
                                }}
                                slotProps={{
                                    textField: {
                                        required: !isView,
                                        fullWidth: true,
                                        ...fieldErrorProps(
                                            dupErrors,
                                            'start_time',
                                            errors.start_time,
                                            'Please set a start time.',
                                        ),
                                        slotProps: {
                                            input: {
                                                endAdornment: (
                                                    <InputAdornment position="end" disablePointerEvents>
                                                        <Box
                                                            component="span"
                                                            sx={{
                                                                maxWidth: 285,
                                                                overflow: 'hidden',
                                                                textOverflow: 'ellipsis',
                                                                whiteSpace: 'nowrap',
                                                            }}
                                                        >
                                                            ({TIMEZONE})
                                                        </Box>
                                                    </InputAdornment>
                                                ),
                                            },
                                        },
                                    },
                                }}
                            />
                        </LocalizationProvider>
                    </Box>
                    <Box data-field="working_hours">
                        <OptionPicker<number>
                            fullWidth
                            disabled={isView}
                            options={WORKING_HOURS_OPTIONS}
                            value={form.working_hours === '' ? null : form.working_hours}
                            onChange={(v) => {
                                set('working_hours', v);
                                clearError('working_hours');
                                clearDupError('working_hours');
                            }}
                            label="Working Hours"
                            required={!isView}
                            {...fieldErrorProps(
                                dupErrors,
                                'working_hours',
                                errors.working_hours,
                                'Please set working hours.',
                            )}
                        />
                    </Box>
                    <Box data-field="break_duration">
                        <OptionPicker<number>
                            fullWidth
                            disabled={isView}
                            options={LUNCH_DURATION_OPTIONS}
                            value={form.break_duration === '' ? null : form.break_duration}
                            onChange={(v) => {
                                set('break_duration', v);
                                clearError('break_duration');
                                clearDupError('break_duration');
                            }}
                            label="Break Duration"
                            required={!isView}
                            {...fieldErrorProps(
                                dupErrors,
                                'break_duration',
                                errors.break_duration,
                                'Please set a break duration.',
                            )}
                        />
                    </Box>
                </Box>
            </Box>

            <Box>
                <SectionLabel>Personal Information</SectionLabel>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: APP_SPACING }}>
                    <Box data-field="birth_date">
                        <DatePicker
                            label="Date of Birth"
                            disabled={isView}
                            sx={{ width: '100%' }}
                            maxDate={dayjs()}
                            value={form.birth_date ? dayjs(form.birth_date) : null}
                            onChange={(v: Dayjs | null) => {
                                set('birth_date', v?.isValid() ? v.format('YYYY-MM-DD') : '');
                                clearDupError('birth_date');
                            }}
                            slotProps={{
                                textField: {
                                    required: false,
                                    ...fieldErrorProps(dupErrors, 'birth_date', false, ''),
                                },
                            }}
                        />
                    </Box>
                    <Box data-field="marital_status">
                        <OptionPicker<MaritalStatus | ''>
                            disabled={isView}
                            options={MARITAL_STATUS_OPTIONS}
                            value={form.marital_status}
                            onChange={(v) => {
                                set('marital_status', v as typeof form.marital_status);
                                clearDupError('marital_status');
                            }}
                            label="Marital Status"
                            {...fieldErrorProps(dupErrors, 'marital_status', false, '')}
                        />
                    </Box>
                    <Box data-field="nationality">
                        <NationalityPicker
                            disabled={isView}
                            value={form.nationality}
                            onChange={(v) => {
                                set('nationality', v);
                                clearDupError('nationality');
                            }}
                            label="Nationality"
                            {...fieldErrorProps(dupErrors, 'nationality', false, '')}
                        />
                    </Box>
                    <Box data-field="religion">
                        <OptionPicker<Religion | ''>
                            disabled={isView}
                            options={RELIGION_OPTIONS}
                            value={form.religion}
                            onChange={(v) => {
                                set('religion', v as typeof form.religion);
                                clearDupError('religion');
                            }}
                            label="Religion"
                            {...fieldErrorProps(dupErrors, 'religion', false, '')}
                        />
                    </Box>
                </Box>
            </Box>

            <Box>
                <SectionLabel>Settings</SectionLabel>
                <Stack spacing={APP_SPACING}>
                    {EMPLOYEE_SETTINGS.map((setting) => (
                        <SettingToggleRow
                            key={setting.key}
                            checked={bindings[setting.key].checked}
                            disabled={isView || (setting.key === 'systemOwner' && !actingIsOwner)}
                            onChange={bindings[setting.key].onChange}
                            label={setting.name}
                            description={setting.description}
                            trailing={hiddenPermissionTypePicker}
                        />
                    ))}
                </Stack>
            </Box>

            <Box>
                <SectionLabel>Permissions</SectionLabel>
                <Stack spacing={APP_SPACING}>
                    {PERMISSIONS.map((module) => {
                        const perm = form.permissions.find((p) => p.module === module.id);
                        const permissionsLocked = form.is_owner;
                        return (
                            <SettingToggleRow
                                key={module.id}
                                checked={!!perm}
                                disabled={isView || permissionsLocked}
                                onChange={() => toggleModule(module.id as Permission['module'])}
                                label={module.label}
                                description={module.description}
                                trailing={
                                    <OptionPicker<'READ' | 'WRITE'>
                                        sx={{ width: 112, flexShrink: 0 }}
                                        disabled={!perm || isView || permissionsLocked}
                                        options={PERMISSION_TYPE_OPTIONS}
                                        value={perm?.type ?? 'READ'}
                                        onChange={(v) => setPermissionType(module.id as Permission['module'], v)}
                                        label="Type"
                                        required={!!perm && !isView && !permissionsLocked}
                                    />
                                }
                            />
                        );
                    })}
                </Stack>
            </Box>
        </Stack>
    );
}
