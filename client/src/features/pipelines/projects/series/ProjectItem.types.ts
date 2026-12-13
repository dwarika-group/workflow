import type { FormFieldConfig } from 'components/FormEngine';
import type { ChainlistFormSetting } from 'features/chainlists/shared/series/ProjectItem.types';

export interface ProjectFormEntry {
    blueprint_id: string;
    name: string;
    form: FormFieldConfig[];
    start_number: number | null;
    setting: ChainlistFormSetting | null;
}

export type PipelineProjectDoerMode = 'EVERYONE' | 'WHITELIST' | 'BLACKLIST';

export interface PipelineProjectData {
    id: string;
    name: string;
    blueprint: { id: string; name: string };
    start_number: number | null;
    forms?: ProjectFormEntry[];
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
