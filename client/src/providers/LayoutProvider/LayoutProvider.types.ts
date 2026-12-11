import type { ComponentType, ReactNode } from 'react';
import type { ModuleId } from 'routes/NavigationContext';
import type { SearchHistoryEntry, SearchHistoryModule } from 'hooks/useSearchHistory';

export interface SearchFilters {
    order: 'NEWEST' | 'OLDEST';
    year: number;
}

type OrderToggleMode = boolean | 'disabled';
export type OrderToggleVisibility = boolean | { list: OrderToggleMode; search: OrderToggleMode };

export interface ModuleSearchConfig {
    searchEnabled?: boolean;
    filtersEnabled?: boolean;
    filtersPersistent?: boolean;
    orderToggle?: OrderToggleVisibility;
    yearDisabled?: boolean;
    orderDisabled?: boolean;
    filterScope?: SearchHistoryModule;
    hint?: string;
}

export interface AppBarContextValue {
    hint: string;
    searchEnabled: boolean;
    filtersEnabled: boolean;
    filtersPersistent: boolean;
    orderToggle: OrderToggleVisibility;
    yearDisabled: boolean;
    orderDisabled: boolean;
    filters: SearchFilters;
    searchTrigger: number;
    history: SearchHistoryEntry[];
    closeSearch: () => void;
    setQuery: (q: string) => void;
    setQueryAndSearch: (q: string) => void;
    registerHint: (hint: string) => void;
    setSearchEnabled: (enabled: boolean) => void;
    setFiltersEnabled: (enabled: boolean) => void;
    setFiltersPersistent: (persistent: boolean) => void;
    setYearDisabled: (disabled: boolean) => void;
    setFilterScope: (scope?: SearchHistoryModule) => void;
    setOrderToggle: (value: OrderToggleVisibility) => void;
    setOrderDisabled: (disabled: boolean) => void;
    setFilters: (filters: SearchFilters) => void;
    registerModuleSearch: (pageId: ModuleId, config: ModuleSearchConfig) => void;
    applyModuleSearch: (pageId: ModuleId) => void;
    submitSearch: () => void;
    removeFromHistory: (id: string) => void;
    clearHistory: () => void;
    setHistorySource: (sourceId: SearchHistoryModule | null) => void;
}

export interface NavTab {
    id: string;
    label: string;
    icon: ComponentType;
    badge?: number | null;
    disabled?: boolean;
    hidden?: boolean;
    onLongPress?: () => void;
}

export interface PlaceholderConfig {
    show: boolean;
    vector?: ReactNode;
    title?: string;
    readModeDescription?: string;
    writeModeDescription?: string;
    canWrite?: boolean;
}

export interface FabConfig {
    show?: boolean;
    disabled?: boolean;
    tooltip: string;
    onClick: () => void;
    onLongPress?: () => void;
    bottom?: number;
}

export interface NavConfig {
    tabs: readonly NavTab[];
    value: string;
    onChange: (value: string) => void;
}

export interface VirtualizedGridProps<T> {
    items: readonly T[];
    minItemWidth: number;
    gap?: number;
    px?: number;
    hasFab?: boolean;
    header?: ReactNode;
    renderItem: (item: T, index: number) => ReactNode;
    getKey?: (item: T, index: number) => string | number;
    hasNextPage?: boolean;
    onLoadMore?: () => Promise<void> | void;
}
