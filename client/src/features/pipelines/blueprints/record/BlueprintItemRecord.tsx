import { useMemo } from 'react';
import { OptionMenu } from 'components';
import { VirtualizedMasonryGrid } from 'layouts';
import { ConfirmDialog, DialogInstances } from 'components';
import { BlueprintItem } from 'features/pipelines/blueprints/series';
import type { PipelineBlueprintData } from 'features/pipelines/blueprints/series/BlueprintItem.types';
import type { BlueprintItemRecordProps } from './BlueprintItemRecord.types';
import { BLUEPRINT_ITEM_GRID_MIN } from './BlueprintItemRecord.model';
import { useBlueprintItemRecordViewModel } from './BlueprintItemRecord.viewmodel';

export default function BlueprintItemRecord({
    items,
    blueprints,
    canWrite = true,
    hasNextPage,
    onLoadMore,
    onModify,
    onModifyForm,
    onRemove,
    onExport,
    onAddStep,
    onAddLinkStep,
    onModifyStep,
    onPreviewStep,
    onRemoveStep,
    onSwapSteps,
    onMoveSteps,
    pendingIds,
    pendingFormIds,
    pendingProjectBlueprintIds,
}: BlueprintItemRecordProps) {
    const {
        menu,
        setAnchor,
        menuItems,
        handleMenuOpen,
        handleMenuClick,
        removeConfirm,
        reorderArmedIds,
        handleExpandedChange,
        isBlueprintMenuPending,
        stepMenuAnchor,
        stepMenuId,
        setStepAnchor,
        stepMenuItems,
        handleStepMenuOpen,
        handleStepMenuClick,
        removeStepConfirm,
    } = useBlueprintItemRecordViewModel(
        items,
        canWrite,
        pendingIds,
        pendingFormIds,
        pendingProjectBlueprintIds,
        onModify,
        onModifyForm,
        onExport,
        onModifyStep,
        onPreviewStep,
    );

    const blueprintById = useMemo(
        () => new Map(blueprints.map((blueprint) => [blueprint.id, blueprint])),
        [blueprints],
    );

    return (
        <>
            <DialogInstances of={removeConfirm}>
                {(removeId, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen}
                        itemPresent={items.some(({ id }) => id === removeId)}
                        description="Do you really want to remove this blueprint?"
                        onCancel={close}
                        onConfirm={() => {
                            onRemove(removeId);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
            <DialogInstances of={removeStepConfirm}>
                {(target, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen}
                        itemPresent={items.some(
                            (item) =>
                                item.id === target.blueprintId && item.steps.some((step) => step.id === target.stepId),
                        )}
                        description="Do you really want to remove this step?"
                        onCancel={close}
                        onConfirm={() => {
                            onRemoveStep(target.blueprintId, target.stepId);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
            <OptionMenu
                anchor={menu && !isBlueprintMenuPending(menu.id) ? menu.anchor : null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => handleMenuClick(item.id)}
            />
            <OptionMenu
                anchor={stepMenuAnchor}
                setAnchor={setStepAnchor}
                items={stepMenuItems}
                onClick={(item) => handleStepMenuClick(item.id)}
            />
            <VirtualizedMasonryGrid
                items={items}
                preserveColumnPlacement={false}
                hasNextPage={hasNextPage}
                onLoadMore={onLoadMore}
                minItemWidth={BLUEPRINT_ITEM_GRID_MIN}
                hasFab={canWrite}
                getKey={(m: PipelineBlueprintData) => m.id}
                renderItem={(m: PipelineBlueprintData, index) => (
                    <BlueprintItem
                        record={m}
                        blueprintById={blueprintById}
                        isMenuOpen={menu?.id === m.id && !isBlueprintMenuPending(m.id)}
                        menuDisabled={isBlueprintMenuPending(m.id)}
                        index={index}
                        canWrite={canWrite}
                        onMenuOpen={handleMenuOpen}
                        onAddStep={onAddStep}
                        onAddLinkStep={onAddLinkStep}
                        onSwapSteps={onSwapSteps}
                        onMoveSteps={onMoveSteps}
                        reorderModeArmed={reorderArmedIds.has(m.id)}
                        onExpandedChange={handleExpandedChange}
                        pendingIds={pendingIds}
                        stepMenuOpenId={stepMenuId ?? null}
                        onStepMenuOpen={handleStepMenuOpen}
                    />
                )}
            />
        </>
    );
}
