import { MarkdownEditor, OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { PageLayout } from 'layouts/PageLayout';
import { ContentDialog, DialogInstances } from 'components';
import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { GuidebooksItem } from 'features/guidebooks/series/Main';
import { GRID_MIN } from './GuidebooksLayout.model';
import { useGuidebooksViewModel } from './GuidebooksLayout.viewmodel';

export default function GuidebooksLayout() {
    const {
        tabs,
        tab,
        setTab,
        GUIDES,
        visibleGuides,
        hasNextPage,
        loadMore,
        menu,
        setMenu,
        menuItems,
        handleMenuClick,
        handleMenuOpen,
        previewDialog,
        isPreviewAllowed,
    } = useGuidebooksViewModel();

    return (
        <>
            <OptionMenu
                anchor={menu?.anchor ?? null}
                setAnchor={(anchor) => setMenu(anchor && menu ? { ...menu, anchor } : null)}
                items={menuItems}
                onClick={handleMenuClick}
            />
            <PageLayout
                disableScroll
                nav={{ tabs, value: tab, onChange: setTab }}
                placeholder={{
                    show: GUIDES.length === 0,
                    title: 'Nothing here yet',
                    readModeDescription:
                        tab === 'CHANGELOG' ? 'Change logs will appear here' : 'Guidebooks will appear here',
                }}
            >
                <VirtualizedGrid
                    key={tab}
                    items={visibleGuides}
                    hasNextPage={hasNextPage}
                    onLoadMore={loadMore}
                    minItemWidth={GRID_MIN}
                    getKey={(guide) => guide.key}
                    renderItem={(guide, index) => (
                        <GuidebooksItem
                            key={guide.key}
                            item={guide}
                            index={index}
                            isMenuOpen={menu?.key === guide.key}
                            onMenuOpen={handleMenuOpen}
                        />
                    )}
                />
            </PageLayout>

            <DialogInstances of={previewDialog}>
                {(entry, { isOpen, close }) => (
                    <DialogItemScope present={isPreviewAllowed(entry)}>
                        <ContentDialog isOpen={isOpen} title={entry.title} onCancel={close}>
                            <MarkdownEditor content={entry.content} readOnly sx={{ p: 0 }} />
                        </ContentDialog>
                    </DialogItemScope>
                )}
            </DialogInstances>
        </>
    );
}
