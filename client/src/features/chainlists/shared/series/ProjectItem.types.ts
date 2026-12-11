export interface ChainlistFormSetting {
    setting_internal_form_enabled: boolean;
    setting_external_form_enabled: boolean;
    setting_password_protect_form: string | null;
    serial_number_limit?: number | null;
    response_deadline?: string | null;
}

export interface ChainlistProjectData {
    id: string;
    name: string;
    blueprint: { id: string; name: string };
    doer_mode?: 'EVERYONE' | 'BLACKLIST' | 'WHITELIST';
    doer_list?: string[];
    start_number: number | null;
    setting_internal_form_enabled: boolean;
    setting_external_form_enabled: boolean;
    form_settings: Record<string, ChainlistFormSetting>;
    created_at: string;
    updated_at: string;
}
