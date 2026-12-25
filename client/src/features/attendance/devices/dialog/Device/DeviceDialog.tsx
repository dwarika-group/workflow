import { Box, CircularProgress, Link, TextField, Tooltip, Typography } from '@mui/material';
import { OptionPicker, ContentDialog, ContentDialogState, isFieldsValid, FieldRow } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { DeviceDialogProps } from './DeviceDialog.types';
import { DEVICE_NAME_MAX, DEVICE_NAME_MIN } from '@shared/device-limits';
import { useDeviceDialogViewModel } from './DeviceDialog.viewmodel';
import { DeviceDialogScreensavers } from './DeviceDialogScreensavers';
import { DeviceDialogVitals } from './DeviceDialogVitals';
import { DeviceDialogLogcat } from './DeviceDialogLogcat';
import { DEVICE_REPAIR_WARNING, DEVICE_SETUP_STEPS } from './DeviceDialog.model';
import { PROTECTED_IMAGE_PROPS, PROTECTED_IMAGE_STYLE } from 'utils/protectedImage';
import { APP_SPACING } from 'config/theme';

export default function DeviceDialog(props: DeviceDialogProps) {
    const { isOpen, forceEnable = false, onCancel } = props;
    const vm = useDeviceDialogViewModel(props);
    const {
        frozenMode,
        isView,
        deviceName,
        setDeviceName,
        status,
        setStatus,
        statusOptions,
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
        visibleTabs,
        activeTab,
        handleTabChange,
        vitals,
        vitalsFaces,
        logLines,
        logsFailed,
        changingVolume,
        handleVolume,
        changingRinger,
        ringerError,
        handleRinger,
        qrCodeSrc,
        qrCodeError,
        handleDownloadApp,
        isDownloading,
        currentScreensavers,
        screensaversComplete,
        pendingScreensaverList,
        noPendingRef,
        contentRef,
        isPreviewOpen,
        screensaversLoading,
    } = vm;

    return (
        <ContentDialog
            isOpen={isOpen && !isPreviewOpen}
            contentRef={contentRef}
            title={
                frozenMode === 'view' ? 'Preview device' : frozenMode === 'create' ? 'Create device' : 'Modify device'
            }
            tabs={
                visibleTabs.length > 1
                    ? {
                          items: visibleTabs.map(({ id, label }) => ({ value: id, label })),
                          value: activeTab,
                          onChange: handleTabChange,
                      }
                    : undefined
            }
            type={frozenMode === 'edit' ? 'modify' : 'create'}
            skipDirtyCheck={forceEnable}
            confirmLabel="Save"
            onConfirm={isView ? undefined : handleSave}
            onCancel={onCancel}
        >
            <ContentDialogState
                valid={
                    !screensaversLoading &&
                    screensaversComplete &&
                    isFieldsValid([deviceName.trim().length >= DEVICE_NAME_MIN, status, country, timezone])
                }
                current={{ deviceName, status, country, timezone, screensavers: currentScreensavers }}
                initialRef={initialFormRef}
            />
            <ContentDialogState
                id="screensaverFiles"
                valid
                current={pendingScreensaverList}
                initialRef={noPendingRef}
            />
            {activeTab === 'general' && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: APP_SPACING }}>
                    <FieldRow>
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
                        <OptionPicker
                            fullWidth
                            required={!isView}
                            disabled={isView}
                            label="Status"
                            options={statusOptions}
                            value={status}
                            onChange={(value) => {
                                setStatus(value as typeof status);
                                clearFieldError('status');
                            }}
                            {...fieldErrorProps(fieldErrors, 'status', false, '')}
                        />
                    </FieldRow>
                    <FieldRow>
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
                    </FieldRow>
                    <DeviceDialogScreensavers vm={vm} />
                </Box>
            )}
            {activeTab === 'pairing' && (
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: APP_SPACING }}>
                    <Box sx={{ display: 'flex', gap: APP_SPACING, alignItems: 'center', maxWidth: '100%' }}>
                        {qrCodeSrc ? (
                            <Box
                                component="img"
                                src={qrCodeSrc}
                                alt="Device QR code"
                                {...PROTECTED_IMAGE_PROPS}
                                sx={{
                                    width: 112,
                                    height: 112,
                                    flexShrink: 0,
                                    bgcolor: 'common.white',
                                    borderRadius: 1,
                                    ...PROTECTED_IMAGE_STYLE,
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
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Box
                                component="ol"
                                sx={{ m: 0, pl: 0, listStylePosition: 'inside', color: 'text.secondary' }}
                            >
                                <Typography component="li" variant="caption" noWrap>
                                    Download the{' '}
                                    <Tooltip describeChild title="Click to download">
                                        <Link
                                            component="button"
                                            type="button"
                                            variant="caption"
                                            color="primary"
                                            sx={{ '&:disabled': { color: 'text.disabled' } }}
                                            disabled={isDownloading}
                                            onClick={handleDownloadApp}
                                        >
                                            Android app
                                        </Link>
                                    </Tooltip>{' '}
                                    on the device.
                                </Typography>
                                {DEVICE_SETUP_STEPS.map((step) => (
                                    <Typography key={step} component="li" variant="caption" noWrap>
                                        {step}
                                    </Typography>
                                ))}
                            </Box>
                        </Box>
                    </Box>
                    <Typography
                        role="note"
                        variant="caption"
                        component="p"
                        sx={{ m: 0, color: 'error.main', textAlign: 'center' }}
                    >
                        {DEVICE_REPAIR_WARNING}
                    </Typography>
                </Box>
            )}
            {activeTab === 'vitals' && (
                <DeviceDialogVitals
                    vitals={vitals}
                    faces={vitalsFaces}
                    changingVolume={changingVolume}
                    onVolume={(direction) => void handleVolume(direction)}
                    changingRinger={changingRinger}
                    ringerError={ringerError}
                    onRinger={(mode) => void handleRinger(mode)}
                />
            )}
            {activeTab === 'logcat' && <DeviceDialogLogcat lines={logLines} failed={logsFailed} />}
        </ContentDialog>
    );
}
