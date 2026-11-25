import { Box, Stack, TextField, InputAdornment, CircularProgress } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/VisibilityTwoTone';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOffTwoTone';
import { TooltipButton } from 'components';
import { OptionPicker, ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { DeviceDialogProps } from './DeviceDialog.types';
import { MAX_WIFI_PASSWORD_CHARS, MIN_DEVICE_NAME_CHARS, MIN_WIFI_PASSWORD_CHARS } from './DeviceDialog.model';
import { useDeviceDialogViewModel } from './DeviceDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function DeviceDialog(props: DeviceDialogProps) {
    const { isOpen, mode, onCancel } = props;
    const {
        frozenMode,
        isView,
        paired,
        deviceName,
        setDeviceName,
        serialNumber,
        macAddress,
        wifiSsid,
        setWifiSsid,
        wifiPassword,
        setWifiPassword,
        countryCode,
        setCountryCode,
        countries,
        showPassword,
        setShowPassword,
        initialFormRef,
        fieldErrors,
        clearFieldError,
        handleSave,
    } = useDeviceDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title={
                frozenMode === 'view' ? 'Preview device' : frozenMode === 'create' ? 'Create device' : 'Modify device'
            }
            type={frozenMode === 'edit' ? 'modify' : 'create'}
            confirmLabel="Save"
            confirmDisabled={!paired}
            onConfirm={isView ? undefined : handleSave}
            onCancel={onCancel}
        >
            <ContentDialogState
                valid={isFieldsValid([
                    deviceName.trim().length >= MIN_DEVICE_NAME_CHARS,
                    wifiSsid,
                    wifiPassword.length >= MIN_WIFI_PASSWORD_CHARS && wifiPassword.length <= MAX_WIFI_PASSWORD_CHARS,
                    countryCode,
                    mode !== 'create' || (serialNumber !== '' && macAddress !== ''),
                ])}
                current={{ deviceName, wifiSsid, wifiPassword, country_code: countryCode }}
                initialRef={initialFormRef}
            />
            <Stack spacing={APP_SPACING}>
                <Box sx={{ display: 'flex', gap: APP_SPACING, alignItems: 'flex-start' }}>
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
                        slotProps={{ htmlInput: { maxLength: 100 } }}
                    />
                    <OptionPicker
                        fullWidth
                        required={!isView}
                        disabled={isView}
                        label="Country"
                        options={countries.map((c) => ({ label: c.name, value: c.code }))}
                        value={countryCode}
                        onChange={(v) => {
                            setCountryCode(v);
                            clearFieldError('timezone');
                        }}
                        {...fieldErrorProps(fieldErrors, 'timezone', false, '')}
                    />
                </Box>

                <Box sx={{ display: 'flex', gap: APP_SPACING, alignItems: 'flex-start' }}>
                    <TextField
                        fullWidth
                        required={!isView}
                        disabled
                        label="Serial Number"
                        value={serialNumber}
                        slotProps={{
                            input: !paired
                                ? {
                                      endAdornment: (
                                          <InputAdornment position="end">
                                              <CircularProgress size={16} />
                                          </InputAdornment>
                                      ),
                                  }
                                : undefined,
                        }}
                    />
                    <TextField
                        fullWidth
                        required={!isView}
                        disabled
                        label="MAC Address"
                        value={macAddress}
                        slotProps={{
                            input: !paired
                                ? {
                                      endAdornment: (
                                          <InputAdornment position="end">
                                              <CircularProgress size={16} />
                                          </InputAdornment>
                                      ),
                                  }
                                : undefined,
                        }}
                    />
                </Box>

                <Box sx={{ display: 'flex', gap: APP_SPACING }}>
                    <TextField
                        fullWidth
                        required={!isView}
                        disabled={isView || !paired}
                        label="Wi-Fi SSID"
                        placeholder="eg. Office Network"
                        value={wifiSsid}
                        onChange={(e) => {
                            setWifiSsid(e.target.value);
                            clearFieldError('wifi_ssid');
                        }}
                        {...fieldErrorProps(fieldErrors, 'wifi_ssid', false, '')}
                        slotProps={{
                            htmlInput: { maxLength: 100 },
                            input:
                                frozenMode === 'create' && !paired
                                    ? {
                                          endAdornment: (
                                              <InputAdornment position="end">
                                                  <CircularProgress size={16} />
                                              </InputAdornment>
                                          ),
                                      }
                                    : undefined,
                        }}
                    />
                    <TextField
                        fullWidth
                        required={!isView}
                        disabled={isView}
                        label="Wi-Fi Password"
                        placeholder="Enter network password"
                        type={showPassword ? 'text' : 'password'}
                        value={wifiPassword}
                        onChange={(e) => {
                            setWifiPassword(e.target.value);
                            clearFieldError('wifi_password');
                        }}
                        {...fieldErrorProps(fieldErrors, 'wifi_password', false, '')}
                        slotProps={{
                            htmlInput: { maxLength: MAX_WIFI_PASSWORD_CHARS },
                            input: {
                                sx: isView ? { pointerEvents: 'auto' } : undefined,
                                endAdornment:
                                    !isView || wifiPassword ? (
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
                                        </InputAdornment>
                                    ) : undefined,
                            },
                        }}
                    />
                </Box>
            </Stack>
        </ContentDialog>
    );
}
