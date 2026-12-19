import Checkbox from '@mui/material/Checkbox';
import { TextSelection } from '@tiptap/pm/state';
import { noteTaskState, toggleNoteTask } from './NoteTaskItem.model';
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';

export default function NoteTaskItemView({ node, editor, getPos }: NodeViewProps) {
    const state = noteTaskState(node);
    const mixed = state === 'mixed';
    const label = node.firstChild?.textContent.trim() || 'Checklist item';

    return (
        <NodeViewWrapper data-note-task>
            <label contentEditable={false} onClick={(event) => event.stopPropagation()}>
                <Checkbox
                    checked={state === 'checked'}
                    indeterminate={mixed}
                    disableRipple
                    slotProps={{ input: { 'aria-label': label, ...(mixed && { 'aria-checked': 'mixed' }) } }}
                    onMouseDown={(event) => event.preventDefault()}
                    onChange={(_event, checked) => {
                        const position = getPos();
                        if (!editor.isEditable || typeof position !== 'number') return;
                        editor
                            .chain()
                            .focus(undefined, { scrollIntoView: false })
                            .command(({ tr }) => toggleNoteTask(tr, position, checked))
                            .command(({ tr }) => {
                                const line = tr.doc.nodeAt(position)?.firstChild;
                                if (!line?.isTextblock) return true;
                                // End of the item's own line: past the item and line openings, then its text.
                                const end = position + 2 + line.content.size;
                                tr.setSelection(TextSelection.create(tr.doc, end));
                                return true;
                            })
                            .run();
                    }}
                    sx={{
                        p: 0,
                        '& .MuiSvgIcon-root': { fontSize: '1rem' },
                        '&.Mui-focusVisible': {
                            outline: '2px solid',
                            outlineColor: 'primary.main',
                            borderRadius: '3px',
                        },
                    }}
                />
            </label>
            <NodeViewContent as="div" />
        </NodeViewWrapper>
    );
}
