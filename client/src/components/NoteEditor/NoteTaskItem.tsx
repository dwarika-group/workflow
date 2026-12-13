import Checkbox from '@mui/material/Checkbox';
import TaskItem from '@tiptap/extension-task-item';
import type { Node } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';

export function noteTaskState(node: Node): 'unchecked' | 'checked' | 'mixed' {
    let hasChecked = false;
    let hasUnchecked = false;
    node.descendants((child) => {
        if (child.type.name !== 'taskItem') return true;
        const state = noteTaskState(child);
        hasChecked ||= state !== 'unchecked';
        hasUnchecked ||= state !== 'checked';
        return false;
    });
    if (hasChecked && hasUnchecked) return 'mixed';
    if (hasChecked) return 'checked';
    if (hasUnchecked) return 'unchecked';
    return node.attrs.checked ? 'checked' : 'unchecked';
}

function setChecked(tr: Transaction, position: number, checked: boolean) {
    const item = tr.doc.nodeAt(position);
    if (item?.type.name === 'taskItem' && item.attrs.checked !== checked) {
        tr.setNodeAttribute(position, 'checked', checked);
    }
}

export function toggleNoteTask(tr: Transaction, position: number, checked: boolean): boolean {
    const item = tr.doc.nodeAt(position);
    if (item?.type.name !== 'taskItem') return false;

    const $position = tr.doc.resolve(position);
    setChecked(tr, position, checked);
    item.descendants((child, offset) => {
        if (child.type.name === 'taskItem') setChecked(tr, position + 1 + offset, checked);
    });
    for (let depth = $position.depth; depth > 0; depth--) {
        if ($position.node(depth).type.name !== 'taskItem') continue;
        const parentPosition = $position.before(depth);
        const parent = tr.doc.nodeAt(parentPosition)!;
        setChecked(tr, parentPosition, noteTaskState(parent) === 'checked');
    }
    return true;
}

function NoteTaskItemView({ node, editor, getPos }: NodeViewProps) {
    const state = noteTaskState(node);
    const mixed = state === 'mixed';
    const label = node.firstChild?.textContent.trim() || 'Checklist item';

    return (
        <NodeViewWrapper data-note-task>
            <label contentEditable={false}>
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
                            .run();
                    }}
                    sx={{
                        p: 0,
                        '& .MuiSvgIcon-root': { fontSize: '1.25rem' },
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

export const NoteTaskItem = TaskItem.extend({
    addNodeView() {
        return ReactNodeViewRenderer(NoteTaskItemView, { as: 'li' });
    },
}).configure({ nested: true });
