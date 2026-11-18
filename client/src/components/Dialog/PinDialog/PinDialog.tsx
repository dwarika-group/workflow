import { useEffect, useRef, useState } from 'react';
import { Box, Button, CircularProgress, Link, Stack, Typography } from '@mui/material';
import { LoginDialogFrame } from '../LoginDialog/LoginDialogFrame';
import { CONTENT_WIDTH } from '../LoginDialog/LoginDialog.model';
import { DialogPriority, useDialogStackVisibility } from '../stack';
import type { PinOtpAction } from 'services/PinService';
import { DigitCodeInput } from './DigitCodeInput';

export interface PinFlow {
    stage: 'unlock' | 'setup' | 'request' | 'otp' | 'loading';
    action?: PinOtpAction;
    proof?: string;
    expires_at?: number;
}

export default function PinDialog({
    flow,
    locked,
    error,
    busy,
    onSubmit,
    onForgot,
    onResend,
    onCancel,
    onLogout,
    logoutDisabled,
}: {
    flow: PinFlow;
    locked: boolean;
    error: string;
    busy: boolean;
    onSubmit: (code: string) => Promise<void>;
    onForgot: () => void;
    onResend: () => void;
    onCancel: () => void;
    onLogout: () => void;
    logoutDisabled: boolean;
}) {
    const [code, setCode] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [mismatch, setMismatch] = useState(false);
    const [now, setNow] = useState(Date.now);
    const confirmationRef = useRef<HTMLDivElement>(null);
    const suppressed = useDialogStackVisibility(true, DialogPriority.LOGIN);
    const setup = flow.stage === 'setup';
    const otp = flow.stage === 'otp';
    const expired = flow.expires_at !== undefined && now >= flow.expires_at * 1000;

    useEffect(() => {
        if (flow.expires_at === undefined) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [flow.expires_at]);

    const submit = async (value: string) => {
        if (busy || expired || !/^\d{4}$/.test(value)) return;
        if (setup && code !== value) {
            setMismatch(true);
            setConfirmation('');
            return;
        }
        setMismatch(false);
        await onSubmit(value);
        setCode('');
        setConfirmation('');
    };
    const title = setup
        ? flow.action
            ? 'Change your PIN'
            : 'Set up your PIN'
        : otp
          ? 'Verify your identity'
          : flow.stage === 'unlock'
            ? 'App locked'
            : 'Account locking';

    return (
        <LoginDialogFrame isOpen suppressed={suppressed}>
            <Stack spacing={3} sx={{ width: '100%', maxWidth: CONTENT_WIDTH, mx: 'auto', alignItems: 'center' }}>
                <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                        {title}
                    </Typography>
                    <Typography
                        variant="caption"
                        color={error || mismatch ? 'error' : 'text.secondary'}
                        role={error || mismatch ? 'alert' : undefined}
                    >
                        {mismatch
                            ? 'PINs do not match. Try again.'
                            : error ||
                              (setup
                                  ? 'Enter a 4-digit PIN, then enter it again.'
                                  : otp
                                    ? 'Enter the code sent to your registered account.'
                                    : 'Enter your 4-digit PIN to continue.')}
                    </Typography>
                </Box>
                {busy || flow.stage === 'loading' || flow.stage === 'request' ? (
                    <CircularProgress aria-label="Verifying account" />
                ) : (
                    <>
                        <DigitCodeInput
                            label={otp ? 'OTP' : setup ? 'New PIN' : 'PIN'}
                            value={code}
                            onChange={setCode}
                            secret={!otp}
                            disabled={expired}
                            autoFocus
                            onComplete={
                                setup
                                    ? () => confirmationRef.current?.querySelector('input')?.focus()
                                    : (value) => {
                                          void submit(value);
                                      }
                            }
                        />
                        {setup && (
                            <Box ref={confirmationRef}>
                                <Typography variant="caption" color="text.secondary">
                                    Confirm PIN
                                </Typography>
                                <DigitCodeInput
                                    label="Confirm PIN"
                                    value={confirmation}
                                    onChange={setConfirmation}
                                    onComplete={(value) => {
                                        void submit(value);
                                    }}
                                />
                            </Box>
                        )}
                        <Button
                            variant="contained"
                            disabled={expired || !/^\d{4}$/.test(code) || (setup && !/^\d{4}$/.test(confirmation))}
                            onClick={() => {
                                void submit(setup ? confirmation : code);
                            }}
                        >
                            {setup
                                ? 'Save PIN'
                                : otp
                                  ? flow.action === 'remove'
                                      ? 'Verify and remove PIN'
                                      : 'Verify OTP'
                                  : 'Unlock'}
                        </Button>
                    </>
                )}
                {flow.stage === 'unlock' && (
                    <Link component="button" disabled={busy} onClick={onForgot}>
                        Forgot PIN?
                    </Link>
                )}
                {(otp || (setup && flow.action)) && (
                    <Stack spacing={1} sx={{ alignItems: 'center' }}>
                        <Typography variant="caption" color="text.secondary">
                            {expired
                                ? otp
                                    ? 'Request a new OTP to continue.'
                                    : 'Verification expired. Request a new OTP.'
                                : `Expires in ${Math.max(0, Math.ceil((flow.expires_at! * 1000 - now) / 1000))} seconds`}
                        </Typography>
                        <Link component="button" disabled={busy} onClick={onResend}>
                            {otp ? 'Resend OTP' : 'Restart verification'}
                        </Link>
                    </Stack>
                )}
                {flow.stage === 'loading' && error && <Button onClick={onResend}>Try again</Button>}
                {flow.stage !== 'unlock' && flow.stage !== 'loading' && (
                    <Link component="button" disabled={busy} onClick={onCancel}>
                        {locked ? 'Back to unlock' : 'Cancel'}
                    </Link>
                )}
                {locked && (
                    <Link component="button" color="warning.main" disabled={busy || logoutDisabled} onClick={onLogout}>
                        Logout
                    </Link>
                )}
            </Stack>
        </LoginDialogFrame>
    );
}
