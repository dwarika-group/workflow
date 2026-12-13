export type RepeatingFrequency =
    'DAILY' | 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'ANNUALLY';

export interface PipelineRepeatingData {
    id: string;
    blueprint: { id: string; name: string };
    project: { id: string; name: string };
    name: string;
    frequency: RepeatingFrequency;
    doer_ids?: string[];
    starts_at: string;
    created_at: string;
}

export interface RepeatingItemProps {
    record: PipelineRepeatingData;
    isMenuOpen?: boolean;
    menuDisabled?: boolean;
    index?: number;
    canWrite?: boolean;
    onMenuOpen?: (id: string, anchor: HTMLElement) => void;
}
