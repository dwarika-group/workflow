import { useRef, useState } from 'react';
import { Box, CircularProgress, Link, Stack, Tooltip, Typography } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { DialogPriority, useDialogStackVisibility } from '../stack';
import { DigitCodeInput } from './DigitCodeInput';
import { SigninDialogFrame } from './SigninDialogFrame';
import { CONTENT_WIDTH, SigninMode, OTP_BOX_SIZE } from './SigninDialog.model';
import type { SigninDialogProps } from './SigninDialog.types';

const tooltipPopper = { sx: { zIndex: (theme: Theme) => theme.zIndex.tooltip + 2 } };

export function PinInput(props: SigninDialogProps) {
    const { isOpen, mode, pending, onVerify, onBack, onForgot, onSignout, signoutDisabled, textData } = props;
    const suppressed = useDialogStackVisibility(isOpen, DialogPriority.SIGNIN);
    const setup = mode === SigninMode.PIN_GENERATE;
    const [pin, setPin] = useState('');
    const pinComplete = /^\d{4}$/.test(pin);
    const [confirmation, setConfirmation] = useState('');
    const [mismatch, setMismatch] = useState(false);
    const [busy, setBusy] = useState(false);
    const submitting = useRef(false);
    const confirmationRef = useRef<HTMLDivElement>(null);
    const message = mismatch ? 'PINs do not match.' : textData.serverMessage || 'Enter your PIN.';

    const submit = async (value: string) => {
        if (submitting.current || !onVerify) return;
        if (setup && value !== pin) {
            setMismatch(true);
            setConfirmation('');
            confirmationRef.current?.querySelector('input')?.focus();
            return;
        }
        submitting.current = true;
        setBusy(true);
        try {
            const verified = setup ? await onVerify(pin, value) : await onVerify(value);
            if (!verified) {
                setPin('');
                setConfirmation('');
            }
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    };

    return (
        <SigninDialogFrame
            isOpen={isOpen}
            suppressed={suppressed}
            showBranding={props.showBranding}
            solidBackdrop={props.solidBackdrop}
            onBack={onBack}
        >
            <Stack spacing={3} sx={{ width: '100%', maxWidth: CONTENT_WIDTH, mx: 'auto' }}>
                <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                        {setup ? 'Set your PIN' : 'Welcome back'}
                    </Typography>
                    <Typography
                        variant="caption"
                        sx={{ color: mismatch || textData.error ? 'error.main' : 'text.secondary' }}
                    >
                        {message}
                    </Typography>
                </Box>
                {busy || pending ? (
                    <Box sx={{ minHeight: OTP_BOX_SIZE, display: 'grid', placeItems: 'center' }}>
                        <CircularProgress />
                    </Box>
                ) : (
                    <>
                        <DigitCodeInput
                            label="PIN"
                            disabled={setup && pinComplete}
                            value={pin}
                            onChange={(value) => {
                                setPin(value);
                                setConfirmation('');
                                setMismatch(false);
                            }}
                            onComplete={
                                setup
                                    ? () =>
                                          requestAnimationFrame(() =>
                                              confirmationRef.current?.querySelector('input')?.focus(),
                                          )
                                    : (value) => {
                                          void submit(value);
                                      }
                            }
                            autoFocus={!suppressed}
                            error={textData.error}
                        />
                        {setup && (
                            <Stack ref={confirmationRef} spacing={1.5}>
                                <Typography variant="caption" sx={{ color: 'text.secondary', textAlign: 'center' }}>
                                    Re-enter your PIN.
                                </Typography>
                                <DigitCodeInput
                                    label="Confirm PIN"
                                    disabled={!pinComplete}
                                    value={confirmation}
                                    onChange={(value) => {
                                        setConfirmation(value);
                                        setMismatch(false);
                                    }}
                                    onComplete={(value) => {
                                        void submit(value);
                                    }}
                                    error={mismatch}
                                />
                            </Stack>
                        )}
                    </>
                )}
                {onSignout && (
                    <Stack
                        direction="row"
                        spacing={1}
                        sx={{ justifyContent: 'center', alignItems: 'center', typography: 'caption' }}
                    >
                        {onForgot && (
                            <>
                                <Tooltip
                                    describeChild
                                    title={suppressed ? '' : 'Reset your PIN using OTP'}
                                    slotProps={{ popper: tooltipPopper }}
                                >
                                    <Link
                                        variant="inherit"
                                        color="primary"
                                        sx={{ '&:disabled': { color: 'text.disabled' } }}
                                        component="button"
                                        disabled={busy || pending}
                                        onClick={onForgot}
                                    >
                                        Forgot
                                    </Link>
                                </Tooltip>
                                <Typography variant="inherit" sx={{ color: 'text.secondary' }}>
                                    •
                                </Typography>
                            </>
                        )}
                        <Tooltip
                            describeChild
                            title={suppressed ? '' : 'Sign out on this device'}
                            slotProps={{ popper: tooltipPopper }}
                        >
                            <Link
                                variant="inherit"
                                color="primary"
                                sx={{ '&:disabled': { color: 'text.disabled' } }}
                                component="button"
                                disabled={busy || pending || signoutDisabled}
                                onClick={onSignout}
                            >
                                Signout
                            </Link>
                        </Tooltip>
                    </Stack>
                )}
                {!setup && (
                    <Typography variant="caption" sx={{ color: 'text.secondary', textAlign: 'center' }}>
                        Engineered by Arghadip
                    </Typography>
                )}
            </Stack>
        </SigninDialogFrame>
    );
}
