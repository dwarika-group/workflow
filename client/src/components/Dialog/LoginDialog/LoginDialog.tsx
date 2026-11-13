import {
    Avatar,
    Box,
    CircularProgress,
    Dialog,
    DialogContent,
    InputAdornment,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import SmsIcon from '@mui/icons-material/SmsTwoTone';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardTwoTone';
import { TooltipButton } from 'components';
import { hiddenDialogSx } from 'components/Dialog/stack';
import { APP_SPACING } from 'config/theme';
import {
    OTP_BOX_SIZE,
    PHONE_MAX_LENGTH,
    CONTENT_WIDTH,
    DIALOG_WIDTH,
    APP_SPACING_PX,
    BACKDROP_PHOTOS,
    backdropAnimation,
} from './LoginDialog.model';
import { useLoginDialogViewModel } from './LoginDialog.viewmodel';
import type { LoginDialogProps } from './LoginDialog.types';
import { PhoneNumberPicker } from 'components';

export function LoginDialog(props: LoginDialogProps) {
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
    } = useLoginDialogViewModel(props);
    const theme = useTheme();

    return (
        <Dialog
            open={props.isOpen}
            maxWidth={false}
            sx={{ zIndex: theme.zIndex.tooltip + 1 }}
            slotProps={{
                backdrop: { sx: [{ backdropFilter: 'blur(6px)' }, suppressed ? hiddenDialogSx : {}] },
                paper: {
                    sx: [
                        { width: DIALOG_WIDTH, maxWidth: 'calc(100vw - 32px)', overflow: 'hidden' },
                        suppressed ? hiddenDialogSx : {},
                    ],
                },
            }}
        >
            <Box
                sx={{
                    bgcolor: 'common.black',
                    px: 4,
                    pt: 3,
                    pb: 3,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 1.5,
                    position: 'relative',
                    overflow: 'hidden',
                    '&::after': {
                        content: '""',
                        position: 'absolute',
                        inset: 0,
                        background: 'rgba(0,0,0,0.65)',
                        pointerEvents: 'none',
                    },
                }}
            >
                {BACKDROP_PHOTOS.map((url, index) => (
                    <Box
                        key={url}
                        aria-hidden
                        sx={{
                            position: 'absolute',
                            inset: 0,
                            backgroundImage: `url(${url})`,
                            backgroundSize: 'cover',
                            backgroundPosition: 'center',
                            opacity: index === 0 ? 1 : 0,
                            animation: backdropAnimation(index),
                            '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
                        }}
                    />
                ))}
                <Avatar
                    src="/favicon.svg"
                    sx={{
                        width: 56,
                        height: 56,
                        bgcolor: 'rgba(255,255,255,0.15)',
                        border: '2px solid rgba(255,255,255,0.25)',
                        zIndex: 1,
                    }}
                />
                <Box sx={{ textAlign: 'center', color: 'white', zIndex: 1 }}>
                    <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                        {import.meta.env.VITE_APP_NAME}
                    </Typography>
                    <Typography
                        sx={{
                            opacity: 0.7,
                            letterSpacing: 2.5,
                            textTransform: 'uppercase',
                            fontSize: '0.65rem',
                            fontWeight: 700,
                            mt: 0.5,
                        }}
                    >
                        {import.meta.env.VITE_ORG_TYPE}
                    </Typography>
                </Box>
            </Box>

            <DialogContent sx={{ px: 4, pt: 4, pb: 5 }}>
                <Box sx={{ width: '100%', maxWidth: CONTENT_WIDTH, mx: 'auto' }}>
                    <Stack spacing={3}>
                        <Box sx={{ textAlign: 'center' }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                                {otpStage ? 'Verify your identity' : 'Welcome back'}
                            </Typography>
                            <Typography variant="caption" color={headerIsError ? 'error' : 'text.secondary'}>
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
                                countryCode={countryCode}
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
                                                        maxLength: 1,
                                                        inputMode: 'numeric' as const,
                                                        pattern: '[0-9]*',
                                                        autoComplete: 'one-time-code',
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
                            color="text.secondary"
                            sx={{ display: 'block', textAlign: 'center' }}
                        >
                            {otpStage && otpCountdown !== null
                                ? otpCountdown
                                : otpStage
                                  ? ''
                                  : 'Engineered by Arghadip'}
                        </Typography>
                    </Stack>
                </Box>
            </DialogContent>
        </Dialog>
    );
}
