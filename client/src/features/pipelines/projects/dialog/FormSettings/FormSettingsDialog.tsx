import { useRef, useState } from 'react';
import { Box, Collapse, Divider, InputAdornment, Paper, Stack, Tab, Tabs, TextField } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopyTwoTone';
import VisibilityIcon from '@mui/icons-material/VisibilityTwoTone';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOffTwoTone';
import { DatePicker, TooltipButton, SectionLabel, SettingToggleRow } from 'components';
import { AdornmentDivider } from 'components/Picker/AdornmentDivider';
import { ContentDialog, ContentDialogState } from 'components';
import { FORM_PASSWORD_MAX_CHARS } from 'features/chainlists/shared/utility/formPassword';
import { FORM_SETTINGS } from './FormSettingsDialog.model';
import type { FormSettingKey } from './FormSettingsDialog.model';
import type { FormSettingsDialogProps } from './FormSettingsDialog.types';
import { useFormSettingsDialogViewModel } from './FormSettingsDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

function CopyField({ label, value, onCopy }: { label: string; value: string; onCopy: () => void }) {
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
                            <TooltipButton label="Copy" aria-label={`Copy ${label}`} onClick={onCopy}>
                                <ContentCopyIcon fontSize="inherit" />
                            </TooltipButton>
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

export default function FormSettingsDialog(props: FormSettingsDialogProps) {
    const { isOpen, canEdit, forceEnable = false, onCancel } = props;
    const [tab, setTab] = useState<'general' | 'webhook'>('general');
    const {
        link,
        endpoint,
        photoUploadEndpoint,
        documentUploadEndpoint,
        bodyJson,
        copyToClipboard,
        formSettingDraft,
        initialFormSettingRef,
        handleToggle,
        limitsEnabled,
        limitsMissing,
        handleLimitsToggle,
        handleSerialLimitChange,
        handleDateLimitChange,
        earliestDateLimit,
        dateLimitDate,
        dateLimitInvalid,
        handlePasswordProtectToggle,
        handlePasswordChange,
        shownPassword,
        passwordProtected,
        passwordError,
        passwordValid,
        passwordHeader,
        displayedPasswordHeader,
        showPassword,
        setShowPassword,
        handleSave,
    } = useFormSettingsDialogViewModel(props);

    const bindings: Record<FormSettingKey, { checked: boolean; onChange: (checked: boolean) => void }> = {
        acceptInternalResponses: {
            checked: formSettingDraft.setting_internal_form_enabled,
            onChange: handleToggle('setting_internal_form_enabled'),
        },
        acceptExternalResponses: {
            checked: formSettingDraft.setting_external_form_enabled,
            onChange: handleToggle('setting_external_form_enabled'),
        },
        limitResponses: { checked: limitsEnabled, onChange: handleLimitsToggle },
        passwordProtectResponses: {
            checked: passwordProtected,
            onChange: handlePasswordProtectToggle,
        },
    };

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Form settings"
            type="modify"
            skipDirtyCheck={forceEnable}
            confirmDisabled={!canEdit}
            onCancel={onCancel}
            onConfirm={handleSave}
        >
            <ContentDialogState
                valid={
                    passwordValid && !limitsMissing && !dateLimitInvalid && formSettingDraft.serial_number_limit !== 0
                }
                current={formSettingDraft}
                initialRef={initialFormSettingRef}
            />
            <Paper
                elevation={24}
                square
                sx={{
                    flexShrink: 0,
                    position: 'sticky',
                    top: '-12px',
                    zIndex: (theme) => theme.zIndex.modal + 1,
                    mx: -1.5,
                    px: 1.5,
                    mb: APP_SPACING,
                    borderBottom: 1,
                    borderColor: 'divider',
                    boxShadow: 'none',
                }}
            >
                <Tabs value={tab} onChange={(_, value) => setTab(value)} centered scrollButtons={false}>
                    <Tab value="general" label="General" />
                    <Tab value="webhook" label="Web hook" />
                </Tabs>
            </Paper>
            {tab === 'general' ? (
                <Stack sx={{ gap: APP_SPACING }} divider={<Divider />}>
                    <Stack spacing={APP_SPACING}>
                        <Collapse in={passwordProtected} unmountOnExit>
                            <TextField
                                fullWidth
                                required={!!shownPassword || !!passwordError}
                                label="Password"
                                placeholder={shownPassword ? 'Enter form password' : 'Enter a new password'}
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                value={shownPassword}
                                onChange={(e) => handlePasswordChange(e.target.value)}
                                error={!!passwordError}
                                helperText={passwordError}
                                slotProps={{
                                    htmlInput: { maxLength: FORM_PASSWORD_MAX_CHARS, readOnly: !canEdit },
                                    input: {
                                        endAdornment: (
                                            <InputAdornment position="end" sx={{ mr: -0.6 }}>
                                                <TooltipButton
                                                    label={showPassword ? 'Hide' : 'Show'}
                                                    onClick={() => setShowPassword((v) => !v)}
                                                >
                                                    {showPassword ? (
                                                        <VisibilityOffIcon fontSize="inherit" />
                                                    ) : (
                                                        <VisibilityIcon fontSize="inherit" />
                                                    )}
                                                </TooltipButton>
                                                <TooltipButton
                                                    label="Copy"
                                                    aria-label="Copy Password"
                                                    disabled={!shownPassword}
                                                    onClick={() => copyToClipboard(shownPassword, 'Password')}
                                                >
                                                    <ContentCopyIcon fontSize="inherit" />
                                                </TooltipButton>
                                            </InputAdornment>
                                        ),
                                    },
                                }}
                            />
                        </Collapse>
                        <Collapse in={limitsEnabled} unmountOnExit>
                            <Box
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                                    gap: APP_SPACING,
                                }}
                            >
                                <TextField
                                    fullWidth
                                    label="Serial Number Limit"
                                    type="tel"
                                    value={formSettingDraft.serial_number_limit ?? ''}
                                    onChange={(event) => handleSerialLimitChange(event.target.value)}
                                    disabled={!canEdit}
                                    required={!dateLimitDate}
                                    error={limitsMissing || formSettingDraft.serial_number_limit === 0}
                                    helperText={
                                        limitsMissing
                                            ? 'Please enter a serial number limit.'
                                            : formSettingDraft.serial_number_limit === 0
                                              ? 'Must be at least 1.'
                                              : undefined
                                    }
                                    slotProps={{
                                        htmlInput: { inputMode: 'numeric', pattern: '[0-9]*', maxLength: 6 },
                                        input: {
                                            startAdornment: (
                                                <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                                                    #
                                                    <AdornmentDivider symmetric />
                                                </Box>
                                            ),
                                        },
                                    }}
                                />
                                <DatePicker
                                    label="Date Limit"
                                    minDate={earliestDateLimit}
                                    value={dateLimitDate}
                                    onChange={handleDateLimitChange}
                                    onDelete={dateLimitDate ? () => handleDateLimitChange(null) : undefined}
                                    disabled={!canEdit}
                                    slotProps={{
                                        textField: {
                                            fullWidth: true,
                                            required: formSettingDraft.serial_number_limit == null,
                                            error: limitsMissing || dateLimitInvalid,
                                            helperText: limitsMissing
                                                ? 'Please select a date limit.'
                                                : dateLimitInvalid
                                                  ? 'Please select a future date.'
                                                  : undefined,
                                        },
                                    }}
                                />
                            </Box>
                        </Collapse>
                    </Stack>
                    <Box>
                        <SectionLabel>Settings</SectionLabel>
                        <Stack spacing={APP_SPACING}>
                            {FORM_SETTINGS.map((setting) => (
                                <SettingToggleRow
                                    key={setting.key}
                                    checked={bindings[setting.key].checked}
                                    onChange={bindings[setting.key].onChange}
                                    disabled={!canEdit}
                                    label={setting.name}
                                    description={setting.description}
                                />
                            ))}
                        </Stack>
                    </Box>
                </Stack>
            ) : (
                <Stack spacing={APP_SPACING}>
                    <CopyField label="Form Link" value={link} onCopy={() => copyToClipboard(link, 'Link')} />
                    <CopyField
                        label="Submission Endpoint POST"
                        value={endpoint}
                        onCopy={() => copyToClipboard(endpoint, 'Endpoint')}
                    />
                    <CopyField
                        label="Photo Upload Endpoint POST"
                        value={photoUploadEndpoint}
                        onCopy={() => copyToClipboard(photoUploadEndpoint, 'Photo upload endpoint')}
                    />
                    <CopyField
                        label="Document Upload Endpoint POST"
                        value={documentUploadEndpoint}
                        onCopy={() => copyToClipboard(documentUploadEndpoint, 'Document upload endpoint')}
                    />
                    <Collapse in={passwordProtected} unmountOnExit>
                        <CopyField
                            label="Header"
                            value={displayedPasswordHeader}
                            onCopy={() => copyToClipboard(passwordHeader, 'Header')}
                        />
                    </Collapse>
                    <TextField
                        fullWidth
                        multiline
                        rows={12}
                        label="Body JSON"
                        value={bodyJson}
                        slotProps={{
                            input: {
                                readOnly: true,
                                endAdornment: (
                                    <InputAdornment position="end" sx={{ mt: -0.5, mr: -0.6 }}>
                                        <TooltipButton
                                            label="Copy"
                                            aria-label="Copy Body JSON"
                                            onClick={() => copyToClipboard(bodyJson, 'Body JSON')}
                                        >
                                            <ContentCopyIcon fontSize="inherit" />
                                        </TooltipButton>
                                    </InputAdornment>
                                ),
                            },
                            htmlInput: {
                                sx: {
                                    fontFamily: 'monospace',
                                    fontSize: 13,
                                    overflowY: 'auto',
                                },
                            },
                        }}
                        sx={{ '& .MuiInputBase-root': { alignItems: 'flex-start' } }}
                    />
                </Stack>
            )}
        </ContentDialog>
    );
}
