import type { KeyboardEvent, ReactNode, Ref } from 'react';

export interface PhoneNumberPickerProps {
    countryCode: string;
    onCountryChange: (countryCode: string) => void;
    phone: string;
    onPhoneChange: (value: string) => void;
    label?: string;
    placeholder?: string;
    disabled?: boolean;
    error?: boolean;
    helperText?: string;
    required?: boolean;
    maxLength?: number;
    inputRef?: Ref<HTMLInputElement>;
    onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
    endAdornment?: ReactNode;
}
