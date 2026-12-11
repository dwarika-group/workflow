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
import indexData from 'features/guidebooks/assets/index';
import { readTabId } from 'utils/tabs';
import { buildGuides, rawModules, TABS } from './GuidebooksLayout.model';
import { getGuidebooksSections } from './GuidebooksSections.model';
import type { MenuState, GuideEntry } from './GuidebooksLayout.types';

export function useGuidebooksViewModel() {
    const { enqueue } = useToastContext();
    const { page } = useNavigationContext();
    const { setFakeBusy } = useAppBar('GUIDEBOOKS');
    const permissions = useMyPermissions();
    const scoped = useScopedStorage();
    const previewRequest = useRef(0);
    const [menu, setMenu] = useState<MenuState | null>(null);
    const [loading, setLoading] = useState<{ key: string; itemId: string } | null>(null);
    const [tab, setTabState] = useState(() =>
        readTabId(TABS, scoped.get(ScopedKey.tab.guidebooks, scoped.get('tab:guidebook', TABS[0].id))),
    );
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        previewRequest.current++;
        setMenu(null);
        setLoading(null);
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.guidebooks, id);
    };
    const allGuides = useMemo(() => buildGuides(permissions), [permissions]);
    const GUIDES = useMemo(() => {
        const activeTabConfig = TABS.find((t) => t.id === tab)!;
        return allGuides.filter((g) => g.type === activeTabConfig.type);
    }, [allGuides, tab]);
    const [openedPreview, setPreview] = useState<GuideEntry | null>(null);
    const preview =
        openedPreview &&
        allGuides.some((guide) => guide.key === openedPreview.key) &&
        (openedPreview.itemId === 'preview' ||
            getGuidebooksSections(openedPreview.key, permissions ?? []).some(({ id }) => id === openedPreview.itemId))
            ? openedPreview
            : null;
    if (openedPreview && !preview) setPreview(null);
    const frozenPreview = useFrozenWhileOpen(preview, preview !== null);

    const hasOpenedRef = useRef(false);
    useEffect(() => {
        if (page !== 'GUIDEBOOKS' || hasOpenedRef.current) return;
        hasOpenedRef.current = true;
        setFakeBusy();
    }, [page, setFakeBusy]);

    const handlePreview = async (key: string, itemId: string, requestId: number, ready: Promise<void>) => {
        const meta = GUIDES.find((g) => g.key === key);
        const entry = indexData.find((e) => e.key === key);
        if (!meta || !entry) return;
        const section = getGuidebooksSections(key, permissions ?? []).find((target) => target.id === itemId);
        const file = section?.file ?? (itemId === 'preview' ? entry.file : undefined);
        if (!file) return;
        const loader = rawModules[`../../assets/${file}`];
        if (!loader) return;
        try {
            const [content] = await Promise.all([
                loader().then(async (text) => {
                    await preloadMarkdown(text);
                    return text;
                }),
                ready,
            ]);
            if (requestId !== previewRequest.current) return;
            const separator = [
                'CHECKLISTS',
                'CHAINLISTS',
                'PERFORMANCE',
                'PIPELINES',
                'EMPLOYEES',
                'TIMETABLES',
            ].includes(key)
                ? '/'
                : ' · ';
            const sectionLabel = key === 'PIPELINES' && section?.id === 'BLUEPRINTS' ? 'Blueprint' : section?.label;
            setPreview({
                ...meta,
                itemId,
                title: sectionLabel ? `${meta.title}${separator}${sectionLabel}` : meta.title,
                content,
            });
        } catch {
            await ready;
            if (requestId !== previewRequest.current) return;
            enqueue({ message: meta.type === 'changelog' ? 'Failed to load changelog' : 'Failed to load guide' });
        }
    };

    const activeMenu = GUIDES.some((guide) => guide.key === menu?.key) ? menu : null;
    if (menu && !activeMenu) setMenu(null);
    const targets = activeMenu ? getGuidebooksSections(activeMenu.key, permissions ?? []) : [];
    const menuItems = (targets.length ? targets : [{ id: 'preview', label: 'Preview', icon: PreviewIcon }]).map(
        ({ id, label, icon }) => ({
            id,
            label,
            icon,
            fetchOnClick: true,
            loading: loading?.key === menu?.key && loading?.itemId === id,
            disabled: loading?.key === menu?.key && loading?.itemId === id,
        }),
    );

    const handleMenuOpen = useCallback((key: string, anchor: HTMLElement) => setMenu({ key, anchor }), [setMenu]);

    const handleMenuClick = (menuItem: { id: string }, ready: Promise<void>) => {
        if (!activeMenu) return;
        const key = activeMenu.key;
        const requestId = ++previewRequest.current;
        setLoading({ key, itemId: menuItem.id });
        return handlePreview(key, menuItem.id, requestId, ready).finally(() => {
            if (requestId !== previewRequest.current) return;
            setMenu((current) => (current?.key === key ? null : current));
            setLoading(null);
        });
    };

    return {
        tabs: TABS,
        tab,
        setTab,
        GUIDES,
        preview,
        frozenPreview,
        menu: activeMenu,
        setMenu,
        menuItems,
        handleMenuClick,
        handleMenuOpen,
        closePreview: () => setPreview(null),
    };
}
