import type { ReactNode } from 'react';

export interface SettingDef<K extends string = string> {
    key: K;
    name: string;
    description: string;
}

export interface SettingToggleRowProps {
    control?: 'switch' | 'checkbox';
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    label: string;
    description: string;
    error?: string;
    trailing?: ReactNode;
}
