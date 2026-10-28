import type { GuidebookItemData } from 'features/guidebook/series/Main';

export interface MenuState {
    key: string;
    anchor: HTMLElement;
}

export interface GuideEntry extends GuidebookItemData {
    content: string;
}
