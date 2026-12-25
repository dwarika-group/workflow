import type { ElementType } from 'react';

export interface OptionMenuItem {
    id: string;
    label: string;
    icon?: ElementType;
    swatch?: string;
    selected?: boolean;
    color?: 'error' | 'warning' | 'success' | 'inherit';
    disabled?: boolean;
    loading?: boolean;
    toggle?: boolean;
    radio?: boolean;
    keepOpen?: boolean;
    /** Start the request during the menu delay. Return its promise from onClick to keep the item pending. */
    fetchOnClick?: boolean;
    items?: OptionMenuItem[];
}

export interface OptionMenuProps {
    depth?: number;
    anchor: HTMLElement | null;
    setAnchor: (anchor: HTMLElement | null) => void;
    items: OptionMenuItem[];
    onClick: (item: OptionMenuItem, ready: Promise<void>) => unknown;
    onClose?: (reason: 'backdropClick' | 'escapeKeyDown') => void;
}
