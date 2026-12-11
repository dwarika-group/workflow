import LocationIcon from '@mui/icons-material/LocationOnTwoTone';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import Collapse from '@mui/material/Collapse';
import PhotosIcon from '@mui/icons-material/PhotoLibraryTwoTone';
import DocumentIcon from '@mui/icons-material/PictureAsPdfTwoTone';
import TextFieldsIcon from '@mui/icons-material/TextFieldsTwoTone';
import NumbersIcon from '@mui/icons-material/NumbersTwoTone';
import FormatAlignJustifyIcon from '@mui/icons-material/FormatAlignJustifyTwoTone';
import EditIcon from '@mui/icons-material/EditTwoTone';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import DownloadIcon from '@mui/icons-material/DownloadTwoTone';
import UploadIcon from '@mui/icons-material/UploadTwoTone';
import MoreVertIcon from '@mui/icons-material/MoreVertTwoTone';
import DragIndicatorIcon from '@mui/icons-material/DragIndicatorTwoTone';
import SwapIcon from '@mui/icons-material/SwapVertTwoTone';
import ReorderIcon from '@mui/icons-material/MoveUpTwoTone';
import { ContentDialog, ContentDialogState } from 'components';
import { TooltipButton, OptionMenu } from 'components';
import { FormField, useFormEnginePreviewState } from 'components/FormEngine';
import type { FormFieldConfig, FormFieldType } from 'features/pipelines/blueprints/series/BlueprintItem.types';
import { groupIndicesByRow } from 'components/FormEngine';
import { isDraggableField, countedFieldCount, MAX_FORM_FIELDS, MAX_FIELDS_PER_ROW } from './FormDesignerDialog.model';
import type { FormDesignerDialogProps, AppendableFieldType } from './FormDesignerDialog.types';
import { useFormDesignerDialogViewModel } from './FormDesignerDialog.viewmodel';
import FormFieldDialog from './FormFieldDialog';
import { stableStringify } from 'utils/stableStringify';
import { APP_SPACING } from 'config/theme';

const TOOLBAR_BUTTONS: { key: AppendableFieldType; label: string; icon: React.ReactNode }[] = [
    { key: 'text', label: 'Text', icon: <TextFieldsIcon fontSize="small" /> },
    { key: 'number', label: 'Number', icon: <NumbersIcon fontSize="small" /> },
    { key: 'options', label: 'Options', icon: <FormatAlignJustifyIcon fontSize="small" /> },
    { key: 'location', label: 'Location', icon: <LocationIcon fontSize="small" /> },
    { key: 'photos', label: 'Photos', icon: <PhotosIcon fontSize="small" /> },
    { key: 'documents', label: 'Documents', icon: <DocumentIcon fontSize="small" /> },
];

const TOOLBAR_ICON_BTN_SX = { borderRadius: '50%', m: 0.5, width: 30, height: 30 } as const;

const TYPE_LABEL: Record<FormFieldType, string> = {
    text: 'Text',
    number: 'Number',
    options: 'Options',
    location: 'Location',
    photos: 'Photos',
    documents: 'Documents',
    duration: 'Duration',
    serial: 'Serial Number',
};

function FormPreview({ fields }: { fields: FormFieldConfig[] }) {
    const { getFormFieldProps } = useFormEnginePreviewState(fields);
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: APP_SPACING, width: '100%' }}>
            {groupIndicesByRow(fields).map((group) => (
                <Stack key={group.join('-')} direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                    {group.map((index) => (
                        <Box key={index} sx={{ flex: 1, minWidth: 0 }}>
                            <FormField field={fields[index]!} {...getFormFieldProps(index, fields[index]!)} />
                        </Box>
                    ))}
                </Stack>
            ))}
        </Box>
    );
}

function FieldTile({
    field,
    index,
    draggable,
    isDragging,
    dropTargetColor,
    showHandle,
    isMenuOpen,
    dragImageRef,
    onDragStart,
    onHandleDragStart,
    onDragEnd,
    onMenuOpen,
}: {
    field: FormFieldConfig;
    index: number;
    draggable: boolean;
    isDragging: boolean;
    dropTargetColor: 'primary' | 'secondary' | null;
    showHandle: boolean;
    isMenuOpen: boolean;
    dragImageRef?: RefObject<HTMLElement | null>;
    onDragStart: (index: number) => void;
    onHandleDragStart: (index: number) => void;
    onDragEnd: () => void;
    onMenuOpen: (index: number, anchor: HTMLElement) => void;
}) {
    const cardRef = useRef<HTMLDivElement>(null);

    return (
        <Box
            ref={cardRef}
            draggable={draggable}
            onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                onDragStart(index);
            }}
            onDragEnd={onDragEnd}
            sx={{
                border: '1px solid',
                borderColor: dropTargetColor ? `${dropTargetColor}.main` : 'divider',
                borderRadius: 1,
                pl: showHandle ? 0 : 1.5,
                pr: 1.5,
                cursor: draggable ? 'grab' : 'default',
                bgcolor: 'searchBar.background',
                width: '100%',
                minWidth: 0,
                height: 56,
                boxSizing: 'border-box',
                opacity: isDragging ? 0.5 : 1,
                transition: 'opacity 0.15s, border-color 0.15s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
            }}
        >
            <Stack direction="row" sx={{ alignItems: 'center', gap: 0, minWidth: 0, height: '100%' }}>
                {showHandle && (
                    <Box
                        draggable
                        onDragStart={(e) => {
                            e.stopPropagation();
                            e.dataTransfer.effectAllowed = 'move';
                            const imageEl = dragImageRef?.current ?? cardRef.current;
                            if (imageEl) {
                                e.dataTransfer.setDragImage(imageEl, e.nativeEvent.offsetX, e.nativeEvent.offsetY);
                            }
                            onHandleDragStart(index);
                        }}
                        onDragEnd={onDragEnd}
                        sx={{
                            alignSelf: 'stretch',
                            display: 'flex',
                            alignItems: 'center',
                            pl: 0.5,
                            pr: 0.75,
                            flexShrink: 0,
                            cursor: 'grab',
                        }}
                    >
                        <DragIndicatorIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                    </Box>
                )}
                <Box sx={{ minWidth: 0 }}>
                    <Typography variant="caption" component="p" noWrap sx={{ m: 0 }} color="text.secondary">
                        {field.label}
                    </Typography>
                    <Typography variant="caption" component="p" noWrap sx={{ m: 0 }} color="text.secondary">
                        {TYPE_LABEL[field.type]}
                    </Typography>
                </Box>
            </Stack>
            <Stack direction="row" sx={{ flexShrink: 0, mr: -0.6 }}>
                <TooltipButton
                    label="Options"
                    onClick={(e) => onMenuOpen(index, e.currentTarget)}
                    sx={{
                        color: isMenuOpen ? 'action.active' : 'inherit',
                        bgcolor: isMenuOpen ? 'action.hover' : 'transparent',
                    }}
                >
                    <MoreVertIcon fontSize="inherit" />
                </TooltipButton>
            </Stack>
        </Box>
    );
}

const isLeavingContainer = (e: React.DragEvent<HTMLElement>): boolean => {
    const related = e.relatedTarget as Node | null;
    return !related || !e.currentTarget.contains(related);
};

function DropZone({ label, onDragEnter, onDrop }: { label: string; onDragEnter?: () => void; onDrop: () => void }) {
    const [isOver, setIsOver] = useState(false);

    return (
        <Box
            onDragEnter={() => {
                setIsOver(true);
                onDragEnter?.();
            }}
            onDragOver={(e) => e.preventDefault()}
            onDragLeave={(e) => {
                if (isLeavingContainer(e)) setIsOver(false);
            }}
            onDrop={(e) => {
                e.preventDefault();
                setIsOver(false);
                onDrop();
            }}
            sx={{
                border: '1px dashed',
                borderColor: 'primary.main',
                borderRadius: 1,
                height: 56,
                flexShrink: 0,
                minWidth: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'text.secondary',
                bgcolor: isOver ? (theme) => alpha(theme.palette.primary.main, 0.12) : 'transparent',
                transition: 'background-color 0.15s',
            }}
        >
            <Typography variant="caption">{label}</Typography>
        </Box>
    );
}

function FormRow({
    group,
    fields,
    dragOverRow,
    draggingIndex,
    dragKind,
    dragOverIndices,
    reorderMode,
    menuOpenIndex,
    onDragOverRow,
    onDragLeaveRow,
    onDragOverSlot,
    onDragOverGroup,
    onDragOverEmpty,
    onDrop,
    onDragStart,
    onDragEnd,
    onRowDragStart,
    onRowDrop,
    onMenuOpen,
}: {
    group: number[];
    fields: FormFieldConfig[];
    dragOverRow: number | null;
    draggingIndex: number | null;
    dragKind: 'slot' | 'row' | null;
    dragOverIndices: number[];
    reorderMode: boolean;
    menuOpenIndex: number | null;
    onDragOverRow: (row: number) => void;
    onDragLeaveRow: (row: number) => void;
    onDragOverSlot: (index: number) => void;
    onDragOverGroup: (indices: number[]) => void;
    onDragOverEmpty: () => void;
    onDrop: (row: number, slot: number, targetIndex: number | null) => void;
    onDragStart: (index: number) => void;
    onDragEnd: () => void;
    onRowDragStart: (index: number) => void;
    onRowDrop: (targetIndices: number[]) => void;
    onMenuOpen: (index: number, anchor: HTMLElement) => void;
}) {
    const rowRef = useRef<HTMLDivElement>(null);
    const firstField = fields[group[0]!]!;
    const rowNumber = firstField.row;

    const isRowReorderDrag = dragKind === 'row';
    const canDropRowHere = isRowReorderDrag && draggingIndex !== null && !group.includes(draggingIndex);
    const isDraggedRow = isRowReorderDrag && draggingIndex !== null && group.includes(draggingIndex);
    const rowReorderColor: 'primary' | 'secondary' = reorderMode ? 'secondary' : 'primary';
    const hasDuration = group.some((i) => fields[i]!.type === 'duration');

    if (typeof rowNumber !== 'number') {
        const index = group[0]!;
        return (
            <Box
                onDragOver={(e) => {
                    if (canDropRowHere) {
                        e.preventDefault();
                        onDragOverGroup(group);
                    }
                }}
                onDragLeave={(e) => {
                    if (isLeavingContainer(e)) onDragLeaveRow(-1);
                }}
                onDrop={(e) => {
                    if (canDropRowHere) {
                        e.preventDefault();
                        onRowDrop(group);
                    }
                }}
            >
                <FieldTile
                    field={fields[index]!}
                    index={index}
                    draggable={false}
                    showHandle
                    isDragging={draggingIndex === index}
                    dropTargetColor={dragOverIndices.includes(index) ? rowReorderColor : null}
                    isMenuOpen={menuOpenIndex === index}
                    onDragStart={onRowDragStart}
                    onHandleDragStart={onRowDragStart}
                    onDragEnd={onDragEnd}
                    onMenuOpen={onMenuOpen}
                />
            </Box>
        );
    }

    const isExpanded = dragKind === 'slot' && draggingIndex !== null && dragOverRow === rowNumber && !hasDuration;

    if (!isExpanded) {
        return (
            <Stack
                ref={rowRef}
                direction={{ xs: 'column', sm: 'row' }}
                spacing={0}
                onDragOver={(e) => {
                    if (dragKind === 'slot') {
                        e.preventDefault();
                        onDragOverRow(rowNumber);
                    } else if (canDropRowHere) {
                        e.preventDefault();
                        onDragOverGroup(group);
                    }
                }}
                onDragLeave={(e) => {
                    if (isLeavingContainer(e)) onDragLeaveRow(rowNumber);
                }}
                onDrop={(e) => {
                    if (canDropRowHere) {
                        e.preventDefault();
                        onRowDrop(group);
                    }
                }}
            >
                {group.map((index, i) => {
                    const fieldDraggable = isDraggableField(fields[index]!);
                    const isTarget = dragOverIndices.includes(index);
                    return (
                        <Fragment key={index}>
                            {i > 0 && (
                                <Box
                                    sx={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        opacity: isDraggedRow ? 0.5 : 1,
                                        transition: 'opacity 0.15s',
                                    }}
                                >
                                    <Box
                                        sx={{
                                            width: { xs: 2, sm: APP_SPACING.sm * 8 },
                                            height: { xs: APP_SPACING.xs * 8, sm: 2 },
                                            bgcolor: 'divider',
                                        }}
                                    />
                                </Box>
                            )}
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                <FieldTile
                                    field={fields[index]!}
                                    index={index}
                                    draggable={fieldDraggable}
                                    isDragging={draggingIndex === index || isDraggedRow}
                                    dropTargetColor={
                                        isTarget ? (dragKind === 'row' ? rowReorderColor : 'primary') : null
                                    }
                                    showHandle={!fieldDraggable || i === 0}
                                    isMenuOpen={menuOpenIndex === index}
                                    dragImageRef={i === 0 ? rowRef : undefined}
                                    onDragStart={fieldDraggable ? onDragStart : onRowDragStart}
                                    onHandleDragStart={onRowDragStart}
                                    onDragEnd={onDragEnd}
                                    onMenuOpen={onMenuOpen}
                                />
                            </Box>
                        </Fragment>
                    );
                })}
            </Stack>
        );
    }

    const draggedInGroup = draggingIndex !== null && group.includes(draggingIndex);
    const slotCount = Math.min(group.length + (draggedInGroup ? 0 : 1), MAX_FIELDS_PER_ROW);
    const slots: (number | null)[] = Array.from({ length: slotCount }, (_, slot) => group[slot] ?? null);

    const expandedGridColumns = Array.from({ length: slotCount }, () => 'minmax(0, 1fr)').join(
        ` ${APP_SPACING.sm * 8}px `,
    );

    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: expandedGridColumns },
                alignItems: 'stretch',
            }}
            onDragOver={(e) => {
                e.preventDefault();
                onDragOverRow(rowNumber);
            }}
            onDragLeave={(e) => {
                if (isLeavingContainer(e)) onDragLeaveRow(rowNumber);
            }}
        >
            {slots.map((index, slot) => (
                <Fragment key={slot}>
                    {slot > 0 && (
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Box
                                sx={{
                                    width: { xs: 2, sm: '100%' },
                                    height: { xs: APP_SPACING.xs * 8, sm: 2 },
                                    bgcolor: 'divider',
                                }}
                            />
                        </Box>
                    )}
                    {index === null ? (
                        <DropZone
                            label="Drop here"
                            onDragEnter={onDragOverEmpty}
                            onDrop={() => onDrop(rowNumber, slot, null)}
                        />
                    ) : (
                        <Box
                            onDragOver={(e) => {
                                e.preventDefault();
                                if (isDraggableField(fields[index]!)) {
                                    onDragOverRow(rowNumber);
                                    onDragOverSlot(index);
                                }
                            }}
                            onDrop={(e) => {
                                e.preventDefault();
                                if (isDraggableField(fields[index]!)) onDrop(rowNumber, slot, index);
                            }}
                            sx={{ minWidth: 0 }}
                        >
                            <FieldTile
                                field={fields[index]!}
                                index={index}
                                draggable={isDraggableField(fields[index]!)}
                                isDragging={draggingIndex === index}
                                dropTargetColor={
                                    dragOverIndices.includes(index) ? (reorderMode ? 'secondary' : 'primary') : null
                                }
                                showHandle={false}
                                isMenuOpen={menuOpenIndex === index}
                                onDragStart={onDragStart}
                                onHandleDragStart={onRowDragStart}
                                onDragEnd={onDragEnd}
                                onMenuOpen={onMenuOpen}
                            />
                        </Box>
                    )}
                </Fragment>
            ))}
        </Box>
    );
}

export default function FormDesignerDialog(props: FormDesignerDialogProps) {
    const { isOpen, onCancel, forceEnable } = props;
    const {
        mode,
        setMode,
        fields,
        error,
        hasPhotos,
        hasDocuments,
        draggingIndex,
        dragKind,
        dragOverRow,
        dragOverIndices,
        reorderMode,
        setReorderMode,
        settingsIndex,
        settingsField,
        existingLabels,
        initialRef,
        handleAppendField,
        handleFieldDragStart,
        handleFieldDragOverRow,
        handleFieldDragLeaveRow,
        handleFieldDragOverSlot,
        handleFieldDragOverGroup,
        handleFieldDragOverEmpty,
        handleFieldDrop,
        handleFieldDragEnd,
        handleDetachDrop,
        handleRowDragStart,
        handleRowDrop,
        handleCloseSettings,
        handleSaveSettings,
        menu,
        menuItems,
        setAnchor,
        handleMenuOpen,
        handleMenuClick,
        handleSave,
        importFileInputRef,
        importing,
        handleExportForm,
        handleImportClick,
        handleImportFileChange,
    } = useFormDesignerDialogViewModel(props);

    const canvasRef = useRef<HTMLDivElement>(null);
    const pointerYRef = useRef<number | null>(null);

    useEffect(() => {
        if (draggingIndex === null) {
            pointerYRef.current = null;
            return;
        }
        const EDGE = 48;
        const STEP = 24;
        const INTERVAL_MS = 120;
        const intervalId = window.setInterval(() => {
            const container = canvasRef.current;
            const y = pointerYRef.current;
            if (!container || y === null) return;
            const rect = container.getBoundingClientRect();
            if (y < rect.top + EDGE) {
                container.scrollTop -= STEP;
            } else if (y > rect.bottom - EDGE) {
                container.scrollTop += STEP;
            }
        }, INTERVAL_MS);
        return () => window.clearInterval(intervalId);
    }, [draggingIndex]);

    return (
        <>
            <ContentDialog
                isOpen={isOpen}
                title="Form designer"
                type="modify"
                skipDirtyCheck={forceEnable}
                onCancel={onCancel}
                onConfirm={handleSave}
            >
                <ContentDialogState valid={!error} current={fields} initialRef={initialRef} select={stableStringify} />
                <Stack spacing={APP_SPACING}>
                    {error && (
                        <Typography role="alert" variant="body2" color="error">
                            {error}
                        </Typography>
                    )}
                    <Box
                        sx={{
                            display: 'flex',
                            flexDirection: { xs: 'column', sm: 'row' },
                            rowGap: { xs: 0.5, sm: 0 },
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            px: 0.5,
                            py: 0.25,
                        }}
                    >
                        <Stack direction="row" spacing={0}>
                            {TOOLBAR_BUTTONS.map(({ key, label, icon }) => (
                                <TooltipButton
                                    key={key}
                                    label={label}
                                    onClick={() => handleAppendField(key)}
                                    disabled={
                                        mode === 'preview' ||
                                        (key === 'photos' && hasPhotos) ||
                                        (key === 'documents' && hasDocuments) ||
                                        ((key === 'text' ||
                                            key === 'number' ||
                                            key === 'options' ||
                                            key === 'location') &&
                                            countedFieldCount(fields) >= MAX_FORM_FIELDS)
                                    }
                                    sx={TOOLBAR_ICON_BTN_SX}
                                >
                                    {icon}
                                </TooltipButton>
                            ))}
                        </Stack>
                        <Stack direction="row" spacing={0} sx={{ alignItems: 'center' }}>
                            <TooltipButton
                                label={reorderMode ? 'Swap' : 'Reorder'}
                                onClick={() => setReorderMode(!reorderMode)}
                                disabled={mode === 'preview'}
                                sx={TOOLBAR_ICON_BTN_SX}
                            >
                                {reorderMode ? <SwapIcon fontSize="small" /> : <ReorderIcon fontSize="small" />}
                            </TooltipButton>
                            <TooltipButton
                                label="Import"
                                onClick={handleImportClick}
                                disabled={mode !== 'edit' || importing}
                                sx={TOOLBAR_ICON_BTN_SX}
                            >
                                {importing ? <CircularProgress size={18} /> : <UploadIcon fontSize="small" />}
                            </TooltipButton>
                            <TooltipButton label="Export" onClick={handleExportForm} sx={TOOLBAR_ICON_BTN_SX}>
                                <DownloadIcon fontSize="small" />
                            </TooltipButton>
                            <input
                                ref={importFileInputRef}
                                type="file"
                                accept="application/json"
                                hidden
                                onChange={handleImportFileChange}
                            />
                            <TooltipButton
                                label={mode === 'edit' ? 'Preview' : 'Edit'}
                                onClick={() => setMode(mode === 'edit' ? 'preview' : 'edit')}
                                sx={TOOLBAR_ICON_BTN_SX}
                            >
                                {mode === 'edit' ? <PreviewIcon fontSize="small" /> : <EditIcon fontSize="small" />}
                            </TooltipButton>
                        </Stack>
                    </Box>
                    <Box
                        ref={canvasRef}
                        onDragOver={(e) => {
                            pointerYRef.current = e.clientY;
                        }}
                        sx={{
                            height: '45vh',
                            overflowY: 'auto',
                            display: 'flex',
                            flexDirection: 'column',
                            p: APP_SPACING,
                            border: 1,
                            borderColor: (theme) => alpha(theme.palette.text.primary, 0.23),
                            borderRadius: 1,
                        }}
                    >
                        {mode === 'preview' ? (
                            <FormPreview fields={fields} />
                        ) : (
                            <>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: APP_SPACING }}>
                                    {groupIndicesByRow(fields).map((group) => (
                                        <FormRow
                                            key={group.join('-')}
                                            group={group}
                                            fields={fields}
                                            dragOverRow={dragOverRow}
                                            draggingIndex={draggingIndex}
                                            dragKind={dragKind}
                                            dragOverIndices={dragOverIndices}
                                            reorderMode={reorderMode}
                                            menuOpenIndex={menu ? Number(menu.id) : null}
                                            onDragOverRow={handleFieldDragOverRow}
                                            onDragLeaveRow={handleFieldDragLeaveRow}
                                            onDragOverSlot={handleFieldDragOverSlot}
                                            onDragOverGroup={handleFieldDragOverGroup}
                                            onDragOverEmpty={handleFieldDragOverEmpty}
                                            onDrop={handleFieldDrop}
                                            onDragStart={handleFieldDragStart}
                                            onDragEnd={handleFieldDragEnd}
                                            onRowDragStart={handleRowDragStart}
                                            onRowDrop={handleRowDrop}
                                            onMenuOpen={handleMenuOpen}
                                        />
                                    ))}
                                </Box>
                                {(() => {
                                    const showDetach =
                                        draggingIndex !== null &&
                                        dragKind === 'slot' &&
                                        (groupIndicesByRow(fields).find((g) => g.includes(draggingIndex))?.length ??
                                            0) > 1;
                                    return (
                                        <Box sx={{ mt: showDetach ? APP_SPACING : 0 }}>
                                            <Collapse in={showDetach} timeout={0}>
                                                <DropZone label="Drop here" onDrop={handleDetachDrop} />
                                            </Collapse>
                                        </Box>
                                    );
                                })()}
                            </>
                        )}
                    </Box>
                </Stack>
                <OptionMenu
                    anchor={menu?.anchor ?? null}
                    setAnchor={setAnchor}
                    items={menuItems}
                    onClick={(item) => handleMenuClick(item.id)}
                />
            </ContentDialog>
            <FormFieldDialog
                isOpen={settingsIndex !== null}
                field={settingsField}
                existingLabels={existingLabels}
                onSave={handleSaveSettings}
                onCancel={handleCloseSettings}
            />
        </>
    );
}
