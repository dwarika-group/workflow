export interface GuidebookItemData {
    key: string;
    title: string;
    description: string;
    dateLabel: string;
    chapterCount: number;
    type: 'basics' | 'others';
}

export interface GuidebookItemProps {
    item: GuidebookItemData;
    index?: number;
    isMenuOpen: boolean;
    onMenuOpen: (key: string, anchor: HTMLElement) => void;
}
