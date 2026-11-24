import { RestrictDialog } from 'components/Dialog/RestrictDialog';
import { PinInput } from './PinInput';
import { Box, CircularProgress, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import SmsIcon from '@mui/icons-material/SmsTwoTone';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardTwoTone';
import { TooltipButton } from 'components';
import { APP_SPACING } from 'config/theme';
import {
    OTP_LENGTH,
    OTP_BOX_SIZE,
    PHONE_MAX_LENGTH,
    CONTENT_WIDTH,
    APP_SPACING_PX,
    SigninMode,
} from './SigninDialog.model';
import { useSigninDialogViewModel } from './SigninDialog.viewmodel';
import type { SigninDialogProps } from './SigninDialog.types';
import { SigninDialogFrame } from './SigninDialogFrame';
import { PhoneNumberPicker } from 'components';

export function SigninDialog(props: SigninDialogProps) {
    switch (props.mode) {
        case SigninMode.RATE_LIMIT:
        case SigninMode.TIME_DILATION:
            return (
                <RestrictDialog
                    isOpen={props.isOpen}
                    message={props.textData.serverMessage}
                    releasedAt={props.releasedAt ?? null}
                    onExhaust={props.onExpire}
                />
            );
        case SigninMode.PIN_GENERATE:
        case SigninMode.PIN_VERIFY:
            return <PinInput {...props} />;
        default:
            return <OtpInput {...props} />;
    }
}

function OtpInput(props: SigninDialogProps) {
    const {
        refs: { phoneInputRef, otpInputRefs },
        suppressed,
        cachedPhone,
        countryCode,
        onCountryChange,
        phoneStage,
        otpStage,
        phoneValue,
        phoneError,
        showNoAccount,
        isSendingOtp,
        otp,
        otpErrors,
        isVerifying,
        phoneHelper,
        headerMessage,
        headerIsError,
        otpCountdown,
        handleSubmit,
        handlePhoneChange,
        handlePhoneKeyDown,
        handleOtpChange,
        handleOtpKeyDown,
        handleOtpPaste,
        handleOtpFocus,
    } = useSigninDialogViewModel(props);

    return (
        <SigninDialogFrame
            isOpen={props.isOpen}
            suppressed={suppressed}
            showBranding={props.showBranding}
            solidBackdrop={props.solidBackdrop}
            onBack={props.onBack}
        >
            <Box sx={{ width: '100%', maxWidth: CONTENT_WIDTH, mx: 'auto' }}>
                <Stack spacing={3}>
                    <Box sx={{ textAlign: 'center' }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                            {otpStage ? 'Verify your identity' : 'Welcome back'}
                        </Typography>
                        <Typography variant="caption" sx={{ color: headerIsError ? 'error.main' : 'text.secondary' }}>
                            {headerMessage}
                        </Typography>
                    </Box>

                    {phoneStage ? (
                        <PhoneNumberPicker
                            inputRef={phoneInputRef}
                            required
                            disabled={isSendingOtp}
                            countryCode={countryCode}
                            onCountryChange={onCountryChange}
                            phone={phoneValue}
                            onPhoneChange={handlePhoneChange}
                            onKeyDown={handlePhoneKeyDown}
                            error={phoneError || showNoAccount}
                            helperText={phoneHelper}
                            maxLength={PHONE_MAX_LENGTH}
                            endAdornment={
                                <InputAdornment position="end" sx={{ mr: -0.6 }}>
                                    {isSendingOtp ? (
                                        <Box
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                width: 40,
                                                height: 40,
                                            }}
                                        >
                                            <CircularProgress size={22} />
                                        </Box>
                                    ) : (
                                        <TooltipButton
                                            label="Continue"
                                            onClick={handleSubmit}
                                            disabled={phoneValue.length < 4}
                                        >
                                            <ArrowForwardIcon fontSize="inherit" />
                                        </TooltipButton>
                                    )}
                                </InputAdornment>
                            }
                        />
                    ) : (
                        <PhoneNumberPicker
                            disabled
                            countryCode={props.phoneCode ?? countryCode}
                            onCountryChange={() => {}}
                            phone={cachedPhone}
                            onPhoneChange={() => {}}
                            endAdornment={
                                <InputAdornment position="end">
                                    <SmsIcon fontSize="small" />
                                </InputAdornment>
                            }
                        />
                    )}

                    {otpStage && (
                        <Box
                            sx={{
                                mt: `${APP_SPACING_PX}px !important`,
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                                minHeight: OTP_BOX_SIZE,
                            }}
                        >
                            {isVerifying ? (
                                <CircularProgress />
                            ) : (
                                <Stack direction="row" spacing={APP_SPACING}>
                                    {otp.map((digit, i) => (
                                        <TextField
                                            key={i}
                                            inputRef={(el) => {
                                                otpInputRefs.current[i] = el;
                                            }}
                                            value={digit}
                                            onChange={(e) => handleOtpChange(i, e.target.value)}
                                            onKeyDown={(e) => handleOtpKeyDown(e, i)}
                                            onPaste={(e) => handleOtpPaste(e, i)}
                                            onFocus={() => handleOtpFocus(i)}
                                            error={otpErrors[i]}
                                            variant="outlined"
                                            sx={{
                                                width: OTP_BOX_SIZE,
                                                '& input': { textAlign: 'center' },
                                            }}
                                            slotProps={{
                                                htmlInput: {
                                                    maxLength: i === 0 ? OTP_LENGTH : 1,
                                                    inputMode: 'numeric' as const,
                                                    pattern: '[0-9]*',
                                                    autoComplete: i === 0 ? 'one-time-code' : 'off',
                                                    'aria-label': `OTP digit ${i + 1}`,
                                                },
                                            }}
                                        />
                                    ))}
                                </Stack>
                            )}
                        </Box>
                    )}

                    <Typography
                        variant="caption"
                        sx={{ color: 'text.secondary', display: 'block', textAlign: 'center' }}
                    >
                        {otpStage && otpCountdown !== null ? otpCountdown : otpStage ? '' : 'Engineered by Arghadip'}
                    </Typography>
                </Stack>
            </Box>
        </SigninDialogFrame>
    );
}
