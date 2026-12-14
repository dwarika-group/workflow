import type { Node } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';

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
