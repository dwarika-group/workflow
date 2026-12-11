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
    record: PipelineProjectData;
    isMenuOpen?: boolean;
    menuDisabled?: boolean;
    index?: number;
    canWrite?: boolean;
    onMenuOpen?: (id: string, anchor: HTMLElement) => void;
}
