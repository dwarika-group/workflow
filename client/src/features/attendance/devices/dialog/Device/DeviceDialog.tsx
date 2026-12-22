import { Box, CircularProgress, Link, TextField, Tooltip, Typography } from '@mui/material';
import WarningIcon from '@mui/icons-material/WarningAmberTwoTone';
import { OptionPicker, ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { DeviceDialogProps } from './DeviceDialog.types';
import { DEVICE_NAME_MAX, DEVICE_NAME_MIN } from '@shared/device-limits';
import { useDeviceDialogViewModel } from './DeviceDialog.viewmodel';
import { DEVICE_REPAIR_WARNING, DEVICE_SETUP_STEPS } from './DeviceDialog.model';
import { APP_SPACING } from 'config/theme';

export default function DeviceDialog(props: DeviceDialogProps) {
    const { isOpen, onCancel } = props;
    const {
        frozenMode,
        isView,
        deviceName,
        setDeviceName,
        country,
        timezone,
        countryOptions,
        timezoneOptions,
        handleCountryChange,
        handleTimezoneChange,
        initialFormRef,
        fieldErrors,
        clearFieldError,
        handleSave,
        showQrCode,
        qrCodeSrc,
        qrCodeError,
        handleDownloadApp,
    } = useDeviceDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title={
                frozenMode === 'view' ? 'Preview device' : frozenMode === 'create' ? 'Create device' : 'Modify device'
            }
            type={frozenMode === 'edit' ? 'modify' : 'create'}
            confirmLabel="Save"
            onConfirm={isView ? undefined : handleSave}
            onCancel={onCancel}
        >
            <ContentDialogState
                valid={isFieldsValid([deviceName.trim().length >= DEVICE_NAME_MIN, country, timezone])}
                current={{ deviceName, country, timezone }}
                initialRef={initialFormRef}
            />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: APP_SPACING }}>
                <TextField
                    fullWidth
                    required={!isView}
                    disabled={isView}
                    label="Name"
                    placeholder="eg. Front Gate Scanner"
                    value={deviceName}
                    onChange={(e) => {
                        setDeviceName(e.target.value);
                        clearFieldError('name');
                    }}
                    {...fieldErrorProps(fieldErrors, 'name', false, '')}
                    slotProps={{ htmlInput: { maxLength: DEVICE_NAME_MAX } }}
                />
                <Box sx={{ display: 'flex', gap: APP_SPACING, alignItems: 'flex-start' }}>
                    <OptionPicker
                        fullWidth
                        required={!isView}
                        disabled={isView}
                        label="Country"
                        options={countryOptions}
                        value={country}
                        onChange={handleCountryChange}
                    />
                    <OptionPicker
                        fullWidth
                        required={!isView}
                        disabled={isView || !country}
                        label="Time zone"
                        options={timezoneOptions}
                        value={timezone}
                        onChange={handleTimezoneChange}
                        {...fieldErrorProps(fieldErrors, 'timezone', false, '')}
                    />
                </Box>
                {showQrCode && (
                    <Box sx={{ display: 'flex', gap: APP_SPACING, alignItems: 'center' }}>
                        {qrCodeSrc ? (
                            <Box
                                component="img"
                                src={qrCodeSrc}
                                alt="Device QR code"
                                sx={{
                                    width: 112,
                                    height: 112,
                                    flexShrink: 0,
                                    bgcolor: 'common.white',
                                    borderRadius: 1,
                                }}
                            />
                        ) : (
                            <Box
                                sx={{
                                    width: 112,
                                    height: 112,
                                    flexShrink: 0,
                                    borderRadius: 1,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    textAlign: 'center',
                                }}
                            >
                                {qrCodeError ? (
                                    <Typography variant="caption" color="error">
                                        {qrCodeError}
                                    </Typography>
                                ) : (
                                    <CircularProgress size={32} />
                                )}
                            </Box>
                        )}
                        <Box component="ol" sx={{ m: 0, pl: 2.5, flex: 1, color: 'text.secondary' }}>
                            <Typography component="li" variant="caption">
                                Download the{' '}
                                <Tooltip describeChild title="Click to download">
                                    <Link
                                        component="button"
                                        type="button"
                                        variant="caption"
                                        color="primary"
                                        onClick={handleDownloadApp}
                                    >
                                        Android app
                                    </Link>
                                </Tooltip>{' '}
                                on the phone.
                            </Typography>
                            {DEVICE_SETUP_STEPS.map((step) => (
                                <Typography key={step} component="li" variant="caption">
                                    {step}
                                </Typography>
                            ))}
                        </Box>
                        <Box
                            role="note"
                            sx={{
                                display: 'flex',
                                gap: 0.5,
                                alignItems: 'flex-start',
                                flex: '0 1 168px',
                                color: 'warning.main',
                            }}
                        >
                            <WarningIcon fontSize="small" sx={{ flexShrink: 0 }} />
                            <Typography variant="caption">{DEVICE_REPAIR_WARNING}</Typography>
                        </Box>
                    </Box>
                )}
            </Box>
        </ContentDialog>
    );
}
