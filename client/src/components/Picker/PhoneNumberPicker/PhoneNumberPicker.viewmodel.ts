import { useEffect, useState } from 'react';
import { COUNTRY_CODE_OPTIONS } from './PhoneNumberPicker.constants';

const DEFAULT_CODE = import.meta.env.VITE_DEFAULT_COUNTRY_CODE || '+91';

export function usePhoneNumberPickerViewModel(
    countryCode: string,
    onCountryChange: (countryCode: string) => void,
    disabled?: boolean,
) {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (disabled || countryCode) return;
        onCountryChange(DEFAULT_CODE);
    }, [disabled, countryCode, onCountryChange]);

    useEffect(() => {
        if (!open) return undefined;
        const handleScroll = (event: Event) => {
            const target = event.target;
            if (target instanceof HTMLElement && target.closest('.MuiAutocomplete-popper')) return;
            setOpen(false);
        };
        window.addEventListener('scroll', handleScroll, true);
        return () => window.removeEventListener('scroll', handleScroll, true);
    }, [open]);

    const options = COUNTRY_CODE_OPTIONS;
    const selected = options.find((o) => o.code === countryCode) ?? null;

    return { open, setOpen, options, selected };
}
