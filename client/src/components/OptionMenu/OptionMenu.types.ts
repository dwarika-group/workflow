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
    /** Start the request during the menu delay. Return its promise from onClick to keep the item pending. */
    fetchOnClick?: boolean;
    items?: OptionMenuItem[];
}

export interface OptionMenuProps {
    nested?: boolean;
    anchor: HTMLElement | null;
    setAnchor: (anchor: HTMLElement | null) => void;
    items: OptionMenuItem[];
    onClick: (item: OptionMenuItem, ready: Promise<void>) => unknown;
    onClose?: (reason: 'backdropClick' | 'escapeKeyDown') => void;
}
