import type { Node } from '@tiptap/pm/model';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { Mapping } from '@tiptap/pm/transform';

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

function strikeOwnText(tr: Transaction, position: number, item: Node, checked: boolean) {
    const strike = tr.doc.type.schema.marks.strike;
    if (!strike) return;
    item.forEach((child, offset) => {
        if (!child.isTextblock || !child.content.size) return;
        const from = position + 2 + offset;
        const to = from + child.content.size;
        if (checked) tr.addMark(from, to, strike.create());
        else tr.removeMark(from, to, strike);
    });
}

function setChecked(tr: Transaction, position: number, checked: boolean) {
    const item = tr.doc.nodeAt(position);
    if (item?.type.name === 'taskItem' && item.attrs.checked !== checked) {
        tr.setNodeAttribute(position, 'checked', checked);
        strikeOwnText(tr, position, item, checked);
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

function ownTextStruck(item: Node): boolean | null {
    let hasText = false;
    let struck = true;
    item.forEach((child) => {
        if (!child.isTextblock) return;
        child.forEach((leaf) => {
            if (!leaf.isText) return;
            hasText = true;
            if (!leaf.marks.some((mark) => mark.type.name === 'strike')) struck = false;
        });
    });
    return hasText ? struck : null;
}

export function syncNoteTaskStrike(
    transactions: readonly Transaction[],
    previous: EditorState,
    state: EditorState,
): Transaction | null {
    if (!transactions.some((transaction) => transaction.docChanged)) return null;
    const mapping = new Mapping();
    for (const transaction of transactions) mapping.appendMapping(transaction.mapping);
    const earlier = new Map<number, { checked: boolean; struck: boolean | null }>();
    previous.doc.descendants((node, position) => {
        if (node.type.name !== 'taskItem') return true;
        const mapped = mapping.mapResult(position, 1);
        if (!mapped.deleted) earlier.set(mapped.pos, { checked: !!node.attrs.checked, struck: ownTextStruck(node) });
        return true;
    });
    const tr = state.tr;
    state.doc.descendants((node, position) => {
        if (node.type.name !== 'taskItem') return true;
        const item = tr.doc.nodeAt(position) ?? node;
        const checked = !!item.attrs.checked;
        const struck = ownTextStruck(item);
        if (struck === null || struck === checked) return true;
        const before = earlier.get(position);
        if (before && before.struck !== null && before.checked === checked && before.struck !== struck)
            toggleNoteTask(tr, position, struck);
        else strikeOwnText(tr, position, item, checked);
        return true;
    });
    return tr.docChanged ? tr : null;
}
