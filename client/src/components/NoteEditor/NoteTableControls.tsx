import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/core';
import { Box, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddTwoTone';
import RemoveIcon from '@mui/icons-material/RemoveTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteOutlineTwoTone';
import { TooltipButton } from 'components/TooltipButton/TooltipButton';
import { NOTE_TABLE_RADIUS, type readNoteTableSelection } from './NoteEditor.model';
import { iconBtnSx } from 'layouts/NoteDrawerLayout/NoteDrawerLayout.model';

type TableSelection = NonNullable<ReturnType<typeof readNoteTableSelection>>;

export function NoteTableControls({ editor, selection }: { editor: Editor; selection: TableSelection }) {
    const wrapper = editor.view.nodeDOM(selection.tableStart - 1);
    if (!(wrapper instanceof HTMLElement) || !wrapper.querySelector('table')) return null;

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
                alignSelf: 'center',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.25,
                direction: 'ltr',
                mt: 0.5,
                mb: 1,
                bgcolor: 'background.paper',
                border: 1,
                borderColor: 'divider',
                borderRadius: NOTE_TABLE_RADIUS,
                boxShadow: 1,
            }}
        >
            {(['row', 'column'] as const).map((axis) => {
                const groupLabel = axis === 'row' ? 'Rows' : 'Columns';
                return (
                    <Box key={axis} role="group" aria-label={groupLabel} sx={{ pt: 0.5, textAlign: 'center' }}>
                        <Typography variant="caption" color="text.secondary" component="div" sx={{ lineHeight: 1.2 }}>
                            {groupLabel}
                        </Typography>
                        <Box sx={{ display: 'flex' }}>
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
                        </Box>
                    </Box>
                );
            })}
            <TooltipButton
                label="Remove table"
                aria-label="Remove table"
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
