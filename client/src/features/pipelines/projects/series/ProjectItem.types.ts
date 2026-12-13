export type PipelineProjectDoerMode = 'EVERYONE' | 'WHITELIST' | 'BLACKLIST';

export interface PipelineProjectData {
    id: string;
    name: string;
    blueprint: { id: string; name: string };
    start_number: number | null;
    doer_ids: string[];
    doer_mode: PipelineProjectDoerMode;
    doer_list: string[];
    setting_internal_form_enabled: boolean;
    setting_external_form_enabled: boolean;
    created_at: string;
    updated_at: string;
}

export interface ProjectItemProps {
    record: Pick<PipelineProjectData, 'id' | 'name' | 'blueprint'>;
    isMenuOpen?: boolean;
    menuDisabled?: boolean;
    index?: number;
    menuEnabled?: boolean;
    onMenuOpen?: (id: string, anchor: HTMLElement) => void;
}
