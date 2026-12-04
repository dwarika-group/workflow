import type { GuidebooksItemData } from 'features/guidebooks/series/Main';

export interface MenuState {
    key: string;
    anchor: HTMLElement;
}

export interface GuideEntry extends GuidebooksItemData {
    itemId: string;
    content: string;
}
