import { useCallback, useEffect, useState } from 'react';
import { useRowMenu } from 'components';
import type { OptionMenuItem } from 'components';
import { isPdfFile } from 'providers/PreviewProvider/previewKinds';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import { isPagedFile, previewFileKey, previewMenuItems } from './PreviewDialog.model';

interface UsePreviewDialogArgs {
    isOpen: boolean;
    files: ResolvedPreviewFile[];
    canRemove: boolean;
    removeDisabled: boolean;
    onDownload: (file: ResolvedPreviewFile) => void;
    onRequestRemove: (file: ResolvedPreviewFile) => void;
}

const isTyping = (target: EventTarget | null): boolean =>
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

export function usePreviewDialogViewModel({
    isOpen,
    files,
    canRemove,
    removeDisabled,
    onDownload,
    onRequestRemove,
}: UsePreviewDialogArgs) {
    const [pages, setPages] = useState<Record<string, number>>({});
    const [pageCounts, setPageCounts] = useState<Record<string, number>>({});

    const pageFor = (key: string) => pages[key] ?? 1;
    const setPageFor = (key: string, page: number) => setPages((prev) => ({ ...prev, [key]: page }));

    const pageCountFor = (file: ResolvedPreviewFile, key: string): number => {
        if (!isPagedFile(file) || file.error) return 0;
        return isPdfFile(file) ? (file.pdf?.numPages ?? 0) : (pageCounts[key] ?? 0);
    };

    const reportPages = useCallback(
        (key: string) => (count: number) =>
            setPageCounts((prev) => (prev[key] === count ? prev : { ...prev, [key]: count })),
        [],
    );

    const onlyFile = files.length === 1 ? files[0] : undefined;
    const onlyKey = onlyFile ? previewFileKey(onlyFile, 0) : null;
    const onlyCount = onlyFile && onlyKey ? pageCountFor(onlyFile, onlyKey) : 0;
    const onlyPage = onlyKey ? pageFor(onlyKey) : 1;

    useEffect(() => {
        if (!isOpen || !onlyKey || onlyCount < 2) return;
        const handleKey = (event: KeyboardEvent) => {
            if (event.defaultPrevented || isTyping(event.target)) return;
            const step =
                event.key === 'ArrowRight' || event.key === 'PageDown'
                    ? 1
                    : event.key === 'ArrowLeft' || event.key === 'PageUp'
                      ? -1
                      : 0;
            if (!step) return;
            const next = Math.min(Math.max(onlyPage + step, 1), onlyCount);
            if (next === onlyPage) return;
            event.preventDefault();
            setPages((prev) => ({ ...prev, [onlyKey]: next }));
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [isOpen, onlyKey, onlyCount, onlyPage]);

    const { menu, openMenu, closeMenu, setAnchor } = useRowMenu();
    const menuFile = menu ? files.find((file, index) => previewFileKey(file, index) === menu.id) : undefined;
    const menuItemsFor = (file: ResolvedPreviewFile) => previewMenuItems(file, canRemove, removeDisabled);

    const handleMenuClick = (item: OptionMenuItem) => {
        closeMenu();
        if (!menuFile) return;
        if (item.id === 'download') onDownload(menuFile);
        if (item.id === 'remove') onRequestRemove(menuFile);
    };

    return {
        pageFor,
        setPageFor,
        pageCountFor,
        reportPages,
        menuItemsFor,
        openMenu,
        menuAnchor: menu && menuFile ? menu.anchor : null,
        menuItems: menuFile ? menuItemsFor(menuFile) : [],
        setMenuAnchor: setAnchor,
        handleMenuClick,
    };
}
