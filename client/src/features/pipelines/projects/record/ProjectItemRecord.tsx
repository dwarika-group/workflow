import { OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { ConfirmDialog } from 'components';
import { ProjectItem } from 'features/pipelines/projects/series';
import type { ProjectItemRecordProps } from './ProjectItemRecord.types';
import { PROJECT_ITEM_GRID_MIN } from './ProjectItemRecord.model';
import { useProjectItemRecordViewModel } from './ProjectItemRecord.viewmodel';

export default function ProjectItemRecord({
    items,
    canWrite = true,
    onModify,
    onRemove,
    onFormSettings,
    hasNextPage,
    onReachedEnd,
    pendingIds,
}: ProjectItemRecordProps) {
    const { menu, setAnchor, menuItems, handleMenuOpen, handleMenuClick, removeTarget, setRemoveTarget } =
        useProjectItemRecordViewModel(items, canWrite, pendingIds, onModify, onFormSettings);

    return (
        <>
            <ConfirmDialog
                isOpen={removeTarget !== null && !pendingIds?.has(removeTarget)}
                itemPresent={items.some(({ id }) => id === removeTarget)}
                description="Do you really want to remove this project?"
                onCancel={() => setRemoveTarget(null)}
                onConfirm={() => {
                    if (removeTarget && !pendingIds?.has(removeTarget)) onRemove(removeTarget);
                    setRemoveTarget(null);
                }}
            />
            <OptionMenu
                anchor={menu && !pendingIds?.has(menu.id) ? menu.anchor : null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => handleMenuClick(item.id)}
            />
            <VirtualizedGrid
                items={items}
                minItemWidth={PROJECT_ITEM_GRID_MIN}
                hasFab={canWrite}
                getKey={(m) => m.id}
                hasNextPage={hasNextPage}
                onLoadMore={onReachedEnd}
                renderItem={(m, index) => (
                    <ProjectItem
                        key={m.id}
                        record={m}
                        isMenuOpen={menu?.id === m.id && !pendingIds?.has(m.id)}
                        menuDisabled={pendingIds?.has(m.id)}
                        index={index}
                        menuEnabled={canWrite}
                        onMenuOpen={handleMenuOpen}
                    />
                )}
            />
        </>
    );
}
