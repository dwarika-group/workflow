import { useRef, useState } from 'react';
import { Box, CircularProgress, Link, Stack, Tooltip, Typography } from '@mui/material';
import { DialogPriority, useDialogStackVisibility } from '../stack';
import { DigitCodeInput } from './DigitCodeInput';
import { LoginDialogFrame } from './LoginDialogFrame';
import { CONTENT_WIDTH, LoginMode, OTP_BOX_SIZE } from './LoginDialog.model';
import type { LoginDialogProps } from './LoginDialog.types';

export function PinInput(props: LoginDialogProps) {
    const { isOpen, mode, pending, onVerify, onBack, onForgot, onLogout, logoutDisabled, textData } = props;
    const suppressed = useDialogStackVisibility(isOpen, DialogPriority.LOGIN);
    const setup = mode === LoginMode.PIN_GENERATE;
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
            if (!(await onVerify(value))) {
                setPin('');
                setConfirmation('');
            }
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    };

    return (
        <LoginDialogFrame isOpen={isOpen} suppressed={suppressed} showBranding={props.showBranding} onBack={onBack}>
            <Stack spacing={3} sx={{ width: '100%', maxWidth: CONTENT_WIDTH, mx: 'auto' }}>
                <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                        {setup ? 'Set your PIN' : 'Welcome back'}
                    </Typography>
                    <Typography variant="caption" color={mismatch || textData.error ? 'error' : 'text.secondary'}>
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
                                <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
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
                {onLogout && (
                    <Stack
                        direction="row"
                        spacing={1}
                        sx={{ justifyContent: 'center', alignItems: 'center', typography: 'caption' }}
                    >
                        {onForgot && (
                            <>
                                <Tooltip describeChild title="Reset your PIN using a code sent to your phone">
                                    <Link
                                        variant="inherit"
                                        component="button"
                                        disabled={busy || pending}
                                        onClick={onForgot}
                                    >
                                        Forgot
                                    </Link>
                                </Tooltip>
                                <Typography variant="inherit" color="text.secondary">
                                    •
                                </Typography>
                            </>
                        )}
                        <Tooltip describeChild title="Sign out of your account on this device">
                            <Link
                                variant="inherit"
                                component="button"
                                color="error.main"
                                disabled={busy || pending || logoutDisabled}
                                onClick={onLogout}
                            >
                                Logout
                            </Link>
                        </Tooltip>
                    </Stack>
                )}
                {!setup && (
                    <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
                        Engineered by Arghadip
                    </Typography>
                )}
            </Stack>
        </LoginDialogFrame>
    );
}
