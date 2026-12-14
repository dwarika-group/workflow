import type { PaginationMeta } from 'utils/pagination';

export interface FormCard {
    id: string;
    project_id: string;
    name: string;
    blueprint: { id: string; name: string };
    doer_ids: string[];
    setting_internal_form_enabled: boolean;
    created_at: string;
    updated_at: string;
    pending?: boolean;
}

export interface FormsPage {
    items: FormCard[];
    pagination: PaginationMeta;
}
