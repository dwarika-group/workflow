import { useState, useRef, useMemo, useEffect, useCallback, startTransition } from 'react';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { preloadMarkdown } from 'components';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { useMyPermissions } from 'providers/AuthProvider';
import { useAppBar } from 'providers/LayoutProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import indexData from 'features/guidebook/content/index';
import { readTabId } from 'utils/tabs';
import { buildGuides, rawModules, TABS } from './GuidebookLayout.model';
import type { MenuState, GuideEntry } from './GuidebookLayout.types';

export function useGuidebookViewModel() {
    const { enqueue } = useToastContext();
    const { page } = useNavigationContext();
    const { setFakeBusy } = useAppBar('GUIDEBOOK');
    const permissions = useMyPermissions();
    const scoped = useScopedStorage();
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.guidebook, TABS[0].id)));
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.guidebook, id);
    };
    const allGuides = useMemo(() => buildGuides(permissions), [permissions]);
    const GUIDES = useMemo(() => {
        const activeTabConfig = TABS.find((t) => t.id === tab)!;
        return allGuides.filter((g) => g.type === activeTabConfig.type);
    }, [allGuides, tab]);
    const [preview, setPreview] = useState<GuideEntry | null>(null);
    const frozenPreview = useFrozenWhileOpen(preview, preview !== null);

    const hasOpenedRef = useRef(false);
    useEffect(() => {
        if (page !== 'GUIDEBOOK' || hasOpenedRef.current) return;
        hasOpenedRef.current = true;
        setFakeBusy();
    }, [page, setFakeBusy]);

    const [menu, setMenu] = useState<MenuState | null>(null);
    const [loadingKey, setLoadingKey] = useState<string | null>(null);

    const handlePreview = async (key: string): Promise<void> => {
        const meta = GUIDES.find((g) => g.key === key);
        const entry = indexData.find((e) => e.key === key);
        if (!meta || !entry) return;
        const loader = rawModules[`../../content/${entry.file}`];
        if (!loader) return;
        const minDelay = new Promise<void>((r) => setTimeout(r, 1000));
        try {
            const [content] = await Promise.all([
                loader().then(async (text) => {
                    await preloadMarkdown(text);
                    return text;
                }),
                minDelay,
            ]);
            setPreview({ ...meta, content });
        } catch {
            enqueue({ message: meta.type === 'changelog' ? 'Failed to load changelog' : 'Failed to load guide' });
        }
    };

    const menuItems = [
        {
            id: 'preview',
            label: 'Preview',
            icon: PreviewIcon,
            loading: loadingKey === menu?.key,
            disabled: loadingKey === menu?.key,
        },
    ];

    const handleMenuOpen = useCallback((key: string, anchor: HTMLElement) => setMenu({ key, anchor }), []);

    const handleMenuClick = (menuItem: { id: string }) => {
        if (!menu) return;
        const key = menu.key;
        if (menuItem.id === 'preview') {
            setLoadingKey(key);
            handlePreview(key).finally(() => {
                setMenu(null);
                setLoadingKey(null);
            });
        }
    };

    return {
        tabs: TABS,
        tab,
        setTab,
        GUIDES,
        preview,
        frozenPreview,
        menu,
        setMenu,
        menuItems,
        handleMenuClick,
        handleMenuOpen,
        closePreview: () => setPreview(null),
    };
}
