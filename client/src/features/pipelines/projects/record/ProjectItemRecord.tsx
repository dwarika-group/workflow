import { OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { ConfirmDialog, DialogInstances } from 'components';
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
    const { menu, setAnchor, menuItems, handleMenuOpen, handleMenuClick, removeConfirm } =
        useProjectItemRecordViewModel(items, canWrite, pendingIds, onModify, onFormSettings);

    return (
        <>
            <DialogInstances of={removeConfirm}>
                {(removeId, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen && !pendingIds?.has(removeId)}
                        itemPresent={items.some(({ id }) => id === removeId)}
                        description="Do you really want to remove this project?"
                        onCancel={close}
                        onConfirm={() => {
                            if (!pendingIds?.has(removeId)) onRemove(removeId);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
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
