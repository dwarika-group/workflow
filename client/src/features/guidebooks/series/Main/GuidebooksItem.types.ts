export interface GuidebooksItemData {
    key: string;
    title: string;
    description: string;
    dateLabel: string;
    count: number;
    type: 'basics' | 'others' | 'changelog';
}

export interface GuidebooksItemProps {
    item: GuidebooksItemData;
    index?: number;
    isMenuOpen: boolean;
    onMenuOpen: (key: string, anchor: HTMLElement) => void;
}
