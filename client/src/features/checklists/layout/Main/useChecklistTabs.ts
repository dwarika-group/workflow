import { useState, useMemo, useEffect, useCallback, startTransition } from 'react';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import type { ModuleId } from 'routes/NavigationContext';
import type { ModuleSearchConfig } from 'providers/LayoutProvider/LayoutProvider.types';
import { readTabId } from 'utils/tabs';
import { TABS } from './ChecklistLayout.model';

export function useChecklistTabs({
    canWrite,
    writeLocked,
    page,
    register,
    setHintText,
}: {
    canWrite: boolean;
    writeLocked: boolean;
    page: ModuleId;
    register: (config: ModuleSearchConfig) => void;
    setHintText: (hint: string) => void;
}) {
    const scoped = useScopedStorage();
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.checklist, TABS[0].id)));
    const setTab = useCallback(
        (next: string) => {
            const id = readTabId(TABS, next);
            startTransition(() => setTabState(id));
            scoped.set(ScopedKey.tab.checklist, id);
        },
        [scoped],
    );
    const visibleTabs = useMemo(
        () =>
            TABS.map((t) =>
                'requiresWrite' in t && t.requiresWrite ? { ...t, hidden: !canWrite, disabled: writeLocked } : t,
            ),
        [canWrite, writeLocked],
    );
    const activeTab = tab === 'DELEGATED' && (!canWrite || writeLocked) ? 'UNPLANNED' : tab;
    const activeTabConfig = useMemo(() => visibleTabs.find((t) => t.id === activeTab)!, [visibleTabs, activeTab]);

    if (page === 'CHECKLISTS') register({ searchEnabled: true, filtersEnabled: true, hint: activeTabConfig.hint });

    useEffect(() => {
        if (page !== 'CHECKLISTS') return;
        setHintText(activeTabConfig.hint);
    }, [page, activeTabConfig, setHintText]);

    return { tab: activeTab, setTab, visibleTabs, activeTabConfig };
}
