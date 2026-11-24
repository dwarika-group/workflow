import type { ElementType } from 'react';

export interface OptionMenuItem {
    id: string;
    label: string;
    icon?: ElementType;
    color?: 'error' | 'warning' | 'success' | 'inherit';
    disabled?: boolean;
    loading?: boolean;
    toggle?: boolean;
    keepOpen?: boolean;
    items?: OptionMenuItem[];
}

export interface OptionMenuProps {
    nested?: boolean;
    anchor: HTMLElement | null;
    setAnchor: (anchor: HTMLElement | null) => void;
    items: OptionMenuItem[];
    onClick: (item: OptionMenuItem) => void;
    onClose?: (reason: 'backdropClick' | 'escapeKeyDown') => void;
}
