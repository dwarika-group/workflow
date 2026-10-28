export interface TimetableItemProps {
    id: string;
    title: string;
    subtitle?: string;
    body?: string;
    avatarUrl?: string;
    showAvatar?: boolean;
    dateLabel: string;
    statusLabel: string;
    isMenuOpen?: boolean;
    disabled?: boolean;
    index?: number;
    onMenuOpen: (id: string, anchor: HTMLElement) => void;
}
