import { useCallback, useState, useMemo } from 'react';
import ModifyIcon from '@mui/icons-material/EditTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import FormIcon from '@mui/icons-material/DynamicFormTwoTone';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import DownloadIcon from '@mui/icons-material/DownloadTwoTone';
import { useRowMenu } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';
import { useIdSet } from 'hooks/useIdSet';
import { MIN_MODIFY_DELAY_MS } from 'features/pipelines/shared/Pipelines.model';
import type { PipelineBlueprintData, PipelineStep } from 'features/pipelines/blueprints/series/BlueprintItem.types';

export function useBlueprintItemRecordViewModel(
    items: PipelineBlueprintData[],
    canWrite: boolean,
    pendingIds: Set<string> | undefined,
    pendingFormIds: Set<string> | undefined,
    pendingProjectBlueprintIds: Set<string> | undefined,
    onModify: (id: string) => void,
    onModifyForm: (id: string) => void,
    onPreview: (id: string) => Promise<void>,
    onExport: (id: string) => void,
    onModifyStep: (blueprintId: string, step: PipelineStep) => void,
    onPreviewStep: (blueprintId: string, step: PipelineStep) => Promise<void>,
) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingIds);
    const [loadingId, setLoadingId] = useState<string | null>(null);
    const [loadingFormId, setLoadingFormId] = useState<string | null>(null);
    const [loadingExportId, setLoadingExportId] = useState<string | null>(null);
    const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
    const [removeTarget, setRemoveTarget] = useState<string | null>(null);
    const reorderArmed = useIdSet();
    const expanded = useIdSet();

    const handleExpandedChange = useCallback((id: string, isExpanded: boolean) => {
        expanded.setPresence(id, isExpanded);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const {
        menu: stepMenu,
        setMenu: setStepMenu,
        openMenu: openStepMenu,
        setAnchor: setStepAnchor,
    } = useRowMenu(pendingIds);
    const [loadingStepId, setLoadingStepId] = useState<string | null>(null);
    const [loadingPreviewStepId, setLoadingPreviewStepId] = useState<string | null>(null);
    const [removeStepTarget, setRemoveStepTarget] = useState<{ blueprintId: string; stepId: string } | null>(null);

    const { writeLocked } = useModuleMode('PIPELINES');
    const menuItems = useMemo(() => {
        if (!canWrite) return [];
        const isPending = !!(menu && pendingIds?.has(menu.id));
        const isFormPending = !!(menu && pendingFormIds?.has(menu.id));
        const isProjectPending = !!(menu && pendingProjectBlueprintIds?.has(menu.id));
        const target = menu ? items.find((i) => i.id === menu.id) : undefined;
        const hasProjects = target?.has_projects === true;
        const isChild = (target?.parents.length ?? 0) > 0;
        const showsForm = !isChild || target?.setting_independent_form;
        const isLoadingPreview = loadingPreviewId === menu?.id;
        return lockWriteActions(
            [
                {
                    id: 'reorder',
                    label: 'Reorder',
                    toggle: !!menu && reorderArmed.ids.has(menu.id),
                    disabled: isPending || !(menu && expanded.ids.has(menu.id)),
                },
                ...(isChild
                    ? [
                          {
                              id: 'preview',
                              label: 'Preview',
                              icon: PreviewIcon,
                              loading: isLoadingPreview,
                              disabled: isLoadingPreview,
                          },
                      ]
                    : []),
                ...(showsForm
                    ? [
                          {
                              id: 'form',
                              label: 'Form',
                              icon: FormIcon,
                              disabled: isPending || isFormPending,
                              loading: loadingFormId === menu?.id,
                          },
                      ]
                    : []),
                {
                    id: 'modify',
                    label: 'Modify',
                    icon: ModifyIcon,
                    disabled: isPending,
                    loading: loadingId === menu?.id,
                },
                ...(isChild
                    ? []
                    : [
                          {
                              id: 'export',
                              label: 'Export',
                              icon: DownloadIcon,
                              disabled: isPending,
                              loading: loadingExportId === menu?.id,
                          },
                      ]),
                {
                    id: 'remove',
                    label: 'Remove',
                    icon: DeleteIcon,
                    color: 'error' as const,
                    disabled: isPending || hasProjects || isChild || isProjectPending,
                },
            ],
            writeLocked,
            ['preview', 'export'],
        );
    }, [
        writeLocked,
        canWrite,
        menu,
        pendingIds,
        pendingFormIds,
        pendingProjectBlueprintIds,
        loadingId,
        loadingFormId,
        loadingExportId,
        loadingPreviewId,
        reorderArmed.ids,
        expanded.ids,
        items,
    ]);

    const handleMenuClick = (itemId: string) => {
        if (!menu) return;
        const id = menu.id;
        if (itemId === 'reorder') {
            reorderArmed.toggle(id);
            return;
        }
        if (itemId === 'modify') {
            setLoadingId(id);
            setTimeout(() => {
                setMenu(null);
                setLoadingId(null);
                onModify(id);
            }, MIN_MODIFY_DELAY_MS);
            return;
        }
        if (itemId === 'preview') {
            setLoadingPreviewId(id);
            onPreview(id).finally(() => {
                setLoadingPreviewId(null);
                setMenu(null);
            });
            return;
        }
        if (itemId === 'form') {
            setLoadingFormId(id);
            setTimeout(() => {
                setMenu(null);
                setLoadingFormId(null);
                onModifyForm(id);
            }, MIN_MODIFY_DELAY_MS);
            return;
        }
        if (itemId === 'export') {
            setLoadingExportId(id);
            setTimeout(() => {
                setMenu(null);
                setLoadingExportId(null);
                onExport(id);
            }, MIN_MODIFY_DELAY_MS);
            return;
        }
        setMenu(null);
        if (itemId === 'remove') setRemoveTarget(id);
    };

    const findStepOwner = useCallback(
        (stepId: string) => {
            for (const blueprint of items) {
                const step = blueprint.steps.find((s) => s.id === stepId);
                if (step) return { blueprintId: blueprint.id, step };
            }
            return undefined;
        },
        [items],
    );

    const stepMenuItems = useMemo(() => {
        const owner = stepMenu ? findStepOwner(stepMenu.id) : undefined;
        const isPending = !!(
            stepMenu &&
            (pendingIds?.has(stepMenu.id) || (owner && pendingIds?.has(owner.blueprintId)))
        );
        const isLoadingPreview = loadingPreviewStepId === stepMenu?.id;
        const previewItem = {
            id: 'preview',
            label: 'Preview',
            icon: PreviewIcon,
            loading: isLoadingPreview,
            disabled: isLoadingPreview,
        };
        if (!canWrite) return [previewItem];
        return lockWriteActions(
            [
                previewItem,
                {
                    id: 'modify',
                    label: 'Modify',
                    icon: ModifyIcon,
                    disabled: isPending,
                    loading: loadingStepId === stepMenu?.id,
                },
                { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const, disabled: isPending },
            ],
            writeLocked,
            ['preview'],
        );
    }, [stepMenu, loadingStepId, loadingPreviewStepId, pendingIds, canWrite, writeLocked, findStepOwner]);

    const handleStepMenuClick = (itemId: string) => {
        if (!stepMenu) return;
        const stepId = stepMenu.id;
        const owner = findStepOwner(stepId);
        if (!owner) {
            setStepMenu(null);
            return;
        }
        const { blueprintId, step } = owner;
        if (itemId === 'preview') {
            setLoadingPreviewStepId(stepId);
            onPreviewStep(blueprintId, step).finally(() => {
                setLoadingPreviewStepId(null);
                setStepMenu(null);
            });
            return;
        }
        if (itemId === 'modify') {
            setLoadingStepId(stepId);
            setTimeout(() => {
                setStepMenu(null);
                setLoadingStepId(null);
                onModifyStep(blueprintId, step);
            }, MIN_MODIFY_DELAY_MS);
            return;
        }
        setStepMenu(null);
        if (itemId === 'remove') setRemoveStepTarget({ blueprintId, stepId });
    };

    return {
        menu,
        setAnchor,
        menuItems,
        handleMenuOpen: openMenu,
        handleMenuClick,
        removeTarget,
        setRemoveTarget,
        reorderArmedIds: reorderArmed.ids,
        handleExpandedChange,
        stepMenu,
        setStepAnchor,
        stepMenuItems,
        handleStepMenuOpen: openStepMenu,
        handleStepMenuClick,
        removeStepTarget,
        setRemoveStepTarget,
    };
}
