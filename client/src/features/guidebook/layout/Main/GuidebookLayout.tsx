import { MarkdownEditor, OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { PageLayout } from 'layouts/PageLayout';
import { ContentDialog } from 'components';
import { GuidebookItem } from 'features/guidebook/series/Main';
import { GRID_MIN } from './GuidebookLayout.model';
import { useGuidebookViewModel } from './GuidebookLayout.viewmodel';

export default function GuidebookLayout() {
    const {
        tabs,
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
        closePreview,
    } = useGuidebookViewModel();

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
                    items={GUIDES}
                    minItemWidth={GRID_MIN}
                    getKey={(guide) => guide.key}
                    renderItem={(guide, index) => (
                        <GuidebookItem
                            key={guide.key}
                            item={guide}
                            index={index}
                            isMenuOpen={menu?.key === guide.key}
                            onMenuOpen={handleMenuOpen}
                        />
                    )}
                />
            </PageLayout>

            <ContentDialog isOpen={preview !== null} title={frozenPreview?.title ?? ''} onCancel={closePreview}>
                <MarkdownEditor content={frozenPreview?.content ?? ''} readOnly sx={{ p: 0 }} />
            </ContentDialog>
        </>
    );
}
