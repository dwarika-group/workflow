import { useState, useRef, useEffect } from 'react';
import type { KeyboardEvent, ClipboardEvent } from 'react';
import { useDialogStackVisibility, DialogPriority } from 'components/Dialog/stack';
import { formatCountdown } from 'utils/dayjs';
import {
    OTP_LENGTH,
    PHONE_MIN_LENGTH,
    PHONE_MAX_LENGTH,
    FOCUS_DELAY_MS,
    EMPTY_OTP,
    NO_ERRORS,
    ALL_ERRORS,
    isPhoneMode,
    isOtpMode,
} from './SigninDialog.model';
import type { SigninDialogProps } from './SigninDialog.types';

export function useSigninDialogViewModel({
    isOpen,
    mode,
    phone = '',
    otpExpiresAt,
    textData,
    onSignin,
    onVerify,
    onBack,
    onExpire,
    errorKey = 0,
}: SigninDialogProps) {
    const [phoneValue, setPhoneValue] = useState('');
    const [countryCode, setCountryCode] = useState('');
    const [phoneError, setPhoneError] = useState(false);
    const [showNoAccount, setShowNoAccount] = useState(false);
    const [isSendingOtp, setIsSendingOtp] = useState(false);
    const [otp, setOtp] = useState<string[]>(EMPTY_OTP);
    const [otpErrors, setOtpErrors] = useState<boolean[]>(NO_ERRORS);
    const [isVerifying, setIsVerifying] = useState(false);
    const sendingOtpRef = useRef(false);
    const verifyingOtpRef = useRef(false);
    const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

    const phoneInputRef = useRef<HTMLInputElement>(null);
    const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
    const submitBtnRef = useRef<HTMLButtonElement>(null);
    const suppressed = useDialogStackVisibility(isOpen, DialogPriority.SIGNIN);
    const programmaticFocusRef = useRef(false);
    const modeRef = useRef(mode);
    const phoneRef = useRef(phone);
    const textDataRef = useRef(textData);
    if (isOpen) {
        modeRef.current = mode;
        phoneRef.current = phone;
        textDataRef.current = textData;
    }
    const cachedMode = modeRef.current;
    const cachedPhone = phoneRef.current;
    const cachedTextData = textDataRef.current;

    const phoneStage = isPhoneMode(cachedMode);
    const otpStage = isOtpMode(cachedMode);

    useEffect(() => {
        if (!isOpen) return;

        const isPhone = isPhoneMode(mode);
        const isOtp = isOtpMode(mode);

        if (isPhone) {
            setPhoneValue(phone);
            setPhoneError(false);
            setShowNoAccount(textDataRef.current.phoneRejected ?? false);
            setIsSendingOtp(false);
            setOtp(EMPTY_OTP);
            setOtpErrors(NO_ERRORS);
        } else if (isOtp) {
            setPhoneError(false);
            setShowNoAccount(false);
            setOtp(EMPTY_OTP);
            setOtpErrors(textDataRef.current.error ? ALL_ERRORS : NO_ERRORS);
            setIsVerifying(false);
        }

        const timer = setTimeout(() => {
            if (isPhone) {
                phoneInputRef.current?.focus();
                if (phone) phoneInputRef.current?.select();
            } else if (isOtp) {
                if (otpInputRefs.current.some((input) => input?.value || input === document.activeElement)) return;
                programmaticFocusRef.current = true;
                otpInputRefs.current[0]?.focus();
            } else {
                submitBtnRef.current?.focus();
            }
        }, FOCUS_DELAY_MS);

        return () => clearTimeout(timer);
    }, [isOpen, mode, phone, errorKey]);

    useEffect(() => {
        if (!isOpen || !otpExpiresAt || !otpStage) {
            setSecondsLeft(null);
            return;
        }
        const update = () => {
            setSecondsLeft(Math.max(0, otpExpiresAt - Math.floor(Date.now() / 1000)));
        };
        update();
        const id = setInterval(update, 1000);
        return () => clearInterval(id);
    }, [isOpen, otpExpiresAt, otpStage]);

    useEffect(() => {
        if (isOpen && secondsLeft === 0 && otpStage) {
            if (onExpire) onExpire();
            else onBack?.();
        }
    }, [isOpen, secondsLeft, otpStage, onExpire, onBack]);

    const verifyOtp = async (code: string) => {
        if (verifyingOtpRef.current) return;
        verifyingOtpRef.current = true;
        setIsVerifying(true);
        let refocus = false;
        try {
            const ok = await onVerify?.(code);
            if (!ok) {
                refocus = true;
                setOtp(EMPTY_OTP);
                setOtpErrors(ALL_ERRORS);
            }
        } finally {
            verifyingOtpRef.current = false;
            setIsVerifying(false);
        }
        if (refocus) {
            setTimeout(() => {
                if (otpInputRefs.current.some((input) => input?.value || input === document.activeElement)) return;
                programmaticFocusRef.current = true;
                otpInputRefs.current[0]?.focus();
            }, FOCUS_DELAY_MS);
        }
    };

    const handleSubmit = async () => {
        if (phoneStage) {
            if (phoneValue.length < PHONE_MIN_LENGTH) {
                setPhoneError(true);
                return;
            }
            if (sendingOtpRef.current) return;
            sendingOtpRef.current = true;
            setIsSendingOtp(true);
            try {
                await onSignin?.(phoneValue);
            } finally {
                sendingOtpRef.current = false;
                setIsSendingOtp(false);
            }
            return;
        }
        if (otpStage) {
            const errors = otp.map((v) => !v);
            if (errors.some(Boolean)) {
                setOtpErrors(errors);
                return;
            }
            await verifyOtp(otp.join(''));
        }
    };

    const handlePhoneChange = (raw: string) => {
        setPhoneValue(raw.replace(/\D/g, '').slice(0, PHONE_MAX_LENGTH));
        if (phoneError) setPhoneError(false);
        if (showNoAccount) setShowNoAccount(false);
    };

    const handlePhoneKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        void handleSubmit();
    };

    const focusOtpBox = (idx: number) => {
        programmaticFocusRef.current = true;
        otpInputRefs.current[idx]?.focus();
    };

    const handleOtpChange = (index: number, raw: string) => {
        const digits = raw.replace(/\D/g, '');
        if (digits.length === OTP_LENGTH) {
            setOtp(digits.split(''));
            setOtpErrors(NO_ERRORS);
            void verifyOtp(digits);
            return;
        }
        const value = raw.slice(-1);
        if (value && !/^\d$/.test(value)) return;
        const newOtp = otp.map((v, i) => (i === index ? value : v));
        setOtp(newOtp);
        if (otpErrors.some(Boolean)) setOtpErrors(NO_ERRORS);
        if (value && index < OTP_LENGTH - 1) {
            focusOtpBox(index + 1);
        } else if (value && index === OTP_LENGTH - 1 && newOtp.every((v) => v)) {
            void verifyOtp(newOtp.join(''));
        }
    };

    const handleOtpKeyDown = (e: KeyboardEvent<HTMLElement>, index: number) => {
        if (e.key === 'Escape' || (e.key === 'Backspace' && !otp[index] && index === 0)) {
            e.preventDefault();
            e.stopPropagation();
            onBack?.();
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            void handleSubmit();
            return;
        }
        if (e.key === 'Backspace' && !otp[index] && index > 0) {
            e.preventDefault();
            focusOtpBox(index - 1);
        }
    };

    const handleOtpPaste = (e: ClipboardEvent<HTMLElement>, index: number) => {
        const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
        if (!pasted) return;
        e.preventDefault();
        const slice = pasted.slice(0, OTP_LENGTH - index);
        const next = [...otp];
        for (let i = 0; i < slice.length; i++) next[index + i] = slice[i];
        setOtp(next);
        setOtpErrors(NO_ERRORS);
        if (next.every(Boolean)) void verifyOtp(next.join(''));
        else focusOtpBox(Math.min(index + slice.length, OTP_LENGTH - 1));
    };

    const handleOtpFocus = (index: number) => {
        if (programmaticFocusRef.current) {
            programmaticFocusRef.current = false;
            return;
        }
        const firstEmpty = otp.findIndex((v) => !v);
        if (firstEmpty !== -1 && firstEmpty !== index) {
            focusOtpBox(firstEmpty);
        }
    };

    const phoneHelper = phoneError
        ? 'Enter a valid phone number.'
        : showNoAccount
          ? cachedTextData.serverMessage
          : undefined;

    const headerServerMessage = cachedTextData.phoneRejected ? '' : cachedTextData.serverMessage;
    const headerMessage = phoneStage ? headerServerMessage || 'Enter your registered number.' : headerServerMessage;
    const headerIsError = (phoneStage && !!headerServerMessage) || cachedTextData.error === true;

    const otpCountdown =
        otpStage && secondsLeft !== null && secondsLeft > 0
            ? `Expires in ${formatCountdown(secondsLeft * 1000)}`
            : null;

    return {
        refs: { phoneInputRef, otpInputRefs, submitBtnRef },
        suppressed,
        cachedPhone,
        countryCode,
        onCountryChange: setCountryCode,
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
    };
}
