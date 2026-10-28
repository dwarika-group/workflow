import type { LeaveItem } from 'features/timetables/shared/utility/types';

export interface LeaveItemProps {
    item: LeaveItem;
    isMenuOpen?: boolean;
    disabled?: boolean;
    index?: number;
    onMenuOpen: (id: string, anchor: HTMLElement) => void;
}
