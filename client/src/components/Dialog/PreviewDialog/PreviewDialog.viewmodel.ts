import { useState } from 'react';
import { useRowMenu } from 'components';
import type { OptionMenuItem } from 'components';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import { previewFileKey, previewMenuItems } from './PreviewDialog.model';

interface UsePreviewDialogArgs {
    files: ResolvedPreviewFile[];
    canRemove: boolean;
    removeDisabled: boolean;
    onDownload: (file: ResolvedPreviewFile) => void;
    onRequestRemove: (file: ResolvedPreviewFile) => void;
}

export function usePreviewDialogViewModel({
    files,
    canRemove,
    removeDisabled,
    onDownload,
    onRequestRemove,
}: UsePreviewDialogArgs) {
    const [pdfPages, setPdfPages] = useState<Record<string, number>>({});
    const pageFor = (key: string) => pdfPages[key] ?? 1;
    const setPageFor = (key: string, page: number) => setPdfPages((prev) => ({ ...prev, [key]: page }));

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
        menuItemsFor,
        openMenu,
        menuAnchor: menu && menuFile ? menu.anchor : null,
        menuItems: menuFile ? menuItemsFor(menuFile) : [],
        setMenuAnchor: setAnchor,
        handleMenuClick,
    };
}
