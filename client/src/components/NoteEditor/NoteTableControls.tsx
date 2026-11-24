import { useEffect, useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/core';
import { cellAround, moveTableColumn, moveTableRow, selectedRect } from '@tiptap/pm/tables';
import { Box } from '@mui/material';
import AddIcon from '@mui/icons-material/AddTwoTone';
import RemoveIcon from '@mui/icons-material/RemoveTwoTone';
import DragIcon from '@mui/icons-material/DragIndicatorTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteOutlineTwoTone';
import { TooltipButton } from 'components/TooltipButton/TooltipButton';
import { readNoteTableSelection } from './NoteEditor.model';
import { iconBtnSx } from 'layouts/NoteDrawerLayout/NoteDrawerLayout.model';

type TableSelection = NonNullable<ReturnType<typeof readNoteTableSelection>>;
type Axis = 'row' | 'column';

export function NoteTableControls({ editor, selection }: { editor: Editor; selection: TableSelection }) {
    const drag = useRef<AbortController | null>(null);
    useEffect(() => () => drag.current?.abort(), []);
    const wrapper = editor.view.nodeDOM(selection.tableStart - 1);
    if (!(wrapper instanceof HTMLElement)) return null;
    const table = wrapper.querySelector('table');
    if (!table) return null;

    const move = (axis: Axis, source: TableSelection, to: number) => {
        const from = source[axis];
        if (to === from || to < 0 || to >= (axis === 'row' ? source.rows : source.columns)) return;
        const command = axis === 'row' ? moveTableRow : moveTableColumn;
        command({ from, to, pos: source.tableStart, select: true })(editor.state, editor.view.dispatch);
        editor.commands.focus();
    };

    const startDrag = (axis: Axis, event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        drag.current?.abort();
        const controller = new AbortController();
        drag.current = controller;
        const sourceDoc = editor.state.doc;
        const pointer = event.pointerId;
        const options = { capture: true, signal: controller.signal };
        const document = table.ownerDocument;
        document.addEventListener(
            'pointercancel',
            (cancelled) => {
                if (cancelled.pointerId === pointer) controller.abort();
            },
            options,
        );
        document.addEventListener(
            'pointerup',
            (drop) => {
                if (drop.pointerId !== pointer) return;
                controller.abort();
                if (editor.state.doc !== sourceDoc) return;
                const cell = document.elementFromPoint(drop.clientX, drop.clientY)?.closest('td, th');
                if (!cell || cell.closest('table') !== table) return;
                const pos = editor.view.posAtDOM(cell, 0);
                const cellPosition = cellAround(editor.state.doc.resolve(pos));
                if (!cellPosition) return;
                const rect = selectedRect(editor.state).map.findCell(cellPosition.pos - selection.tableStart);
                move(axis, selection, axis === 'row' ? rect.top : rect.left);
            },
            options,
        );
    };

    const moveWithKey = (axis: Axis, event: KeyboardEvent<HTMLButtonElement>) => {
        const keys = axis === 'row' ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
        const index = keys.indexOf(event.key);
        if (index === -1) return;
        event.preventDefault();
        event.stopPropagation();
        const rtl = axis === 'column' && getComputedStyle(table).direction === 'rtl';
        move(axis, selection, selection[axis] + (index === 0 ? -1 : 1) * (rtl ? -1 : 1));
    };

    return createPortal(
        <Box
            className="note-table-controls"
            contentEditable={false}
            role="toolbar"
            aria-label="Note table"
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => event.stopPropagation()}
            sx={{
                order: -1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.25,
                direction: 'ltr',
            }}
        >
            {(['row', 'column'] as const).map((axis) => (
                <Box key={axis} role="group" aria-label={axis === 'row' ? 'Rows' : 'Columns'} sx={{ display: 'flex' }}>
                    <TooltipButton
                        label={`Add ${axis}`}
                        aria-label={`Add ${axis}`}
                        size="small"
                        sx={iconBtnSx}
                        onClick={() => {
                            const chain = editor.chain().focus();
                            if (axis === 'row') chain.addRowAfter().run();
                            else chain.addColumnAfter().run();
                        }}
                    >
                        <AddIcon fontSize="small" />
                    </TooltipButton>
                    <TooltipButton
                        label={`Remove ${axis}`}
                        aria-label={`Remove ${axis}`}
                        size="small"
                        sx={iconBtnSx}
                        disabled={(axis === 'row' ? selection.rows : selection.columns) <= 1}
                        onClick={() => {
                            const chain = editor.chain().focus();
                            if (axis === 'row') chain.deleteRow().run();
                            else chain.deleteColumn().run();
                        }}
                    >
                        <RemoveIcon fontSize="small" />
                    </TooltipButton>
                    <TooltipButton
                        label={`Drag ${axis}`}
                        aria-label={`Move ${axis}`}
                        size="small"
                        sx={{ ...iconBtnSx, cursor: 'grab', touchAction: 'none', '&:active': { cursor: 'grabbing' } }}
                        disabled={(axis === 'row' ? selection.rows : selection.columns) <= 1}
                        onPointerDown={(event) => startDrag(axis, event)}
                        onKeyDown={(event) => moveWithKey(axis, event)}
                    >
                        <DragIcon
                            fontSize="small"
                            sx={axis === 'column' ? { transform: 'rotate(90deg)' } : undefined}
                        />
                    </TooltipButton>
                </Box>
            ))}
            <TooltipButton
                label="Delete table"
                aria-label="Delete table"
                size="small"
                color="error"
                sx={iconBtnSx}
                onClick={() => editor.chain().focus().deleteTable().run()}
            >
                <DeleteIcon fontSize="small" />
            </TooltipButton>
        </Box>,
        wrapper,
    );
}
