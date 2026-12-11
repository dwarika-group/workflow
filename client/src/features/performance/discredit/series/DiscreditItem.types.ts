import type { Discredit } from 'features/performance/discredit/dialog';

export interface DiscreditItemProps {
    item: Discredit;
    canWrite: boolean;
    isMenuOpen: boolean;
    menuDisabled?: boolean;
    index?: number;
    onMenuOpen: (id: string, anchor: HTMLElement) => void;
}
