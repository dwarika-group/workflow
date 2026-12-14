import { Extension } from '@tiptap/core';
import type { Command } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { ReactNodeViewRenderer } from '@tiptap/react';
import NoteTaskItemView from './NoteTaskItem';
import { TextSelection } from '@tiptap/pm/state';
import { CellSelection, isInTable, selectedRect } from '@tiptap/pm/tables';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import {
    isSafeNoteLink,
    isSafeNoteImage,
    MAX_NOTE_TABLE_ROWS,
    removeEmptyMiddleOrderedItem,
    selectNoteSection,
} from './NoteEditor.model';
import { NoteSyntaxHighlighting } from './noteSyntaxHighlighting';

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        noteIndent: {
            indentNote: () => ReturnType;
            outdentNote: () => ReturnType;
        };
    }
}

const NoteLinkUnderline = Extension.create({
    name: 'noteLinkUnderline',
    addGlobalAttributes() {
        return [
            {
                types: ['link'],
                attributes: {
                    underlined: {
                        default: true,
                        parseHTML: (element) => element.getAttribute('data-underline') !== 'false',
                        renderHTML: (attrs) => (attrs.underlined === false ? { 'data-underline': 'false' } : {}),
                    },
                },
            },
        ];
    },
});

const NoteOrderedListDelete = Extension.create({
    name: 'noteOrderedListDelete',
    priority: 110,
    addKeyboardShortcuts() {
        const remove = () => {
            const { state, view } = this.editor;
            const transaction = removeEmptyMiddleOrderedItem(state);
            if (!transaction) return false;
            view.dispatch(transaction);
            return true;
        };
        return { Backspace: remove, 'Mod-Backspace': remove, Delete: remove };
    },
});

const NoteSelectAll = Extension.create({
    name: 'noteSelectAll',
    priority: 110,
    addKeyboardShortcuts() {
        return {
            'Mod-a': () => {
                const { state, view } = this.editor;
                const transaction = selectNoteSection(state);
                if (!transaction) return false;
                if (transaction.selectionSet) view.dispatch(transaction);
                return true;
            },
        };
    },
});

const NoteTableEnter = Extension.create({
    name: 'noteTableEnter',
    priority: 110,
    addKeyboardShortcuts() {
        return {
            Enter: () => {
                const { state } = this.editor;
                if (!state.selection.empty || !isInTable(state)) return false;
                const { bottom, right, map } = selectedRect(state);
                if (bottom !== map.height || right !== map.width || map.height >= MAX_NOTE_TABLE_ROWS) return false;
                return this.editor.chain().addRowAfter().goToNextCell().run();
            },
            Tab: () => {
                const { state } = this.editor;
                if (!isInTable(state)) return false;
                const { bottom, right, map, table, tableStart } = selectedRect(state);
                if (bottom !== map.height || right !== map.width || map.height < MAX_NOTE_TABLE_ROWS) return false;
                const afterTable = state.doc.resolve(tableStart - 1 + table.nodeSize);
                const selection = TextSelection.findFrom(afterTable, 1, true);
                if (selection) this.editor.view.dispatch(state.tr.setSelection(selection).scrollIntoView());
                return true;
            },
        };
    },
});

export function toggleNoteList(type: 'bulletList' | 'orderedList' | 'taskList'): Command {
    const item = type === 'taskList' ? 'taskItem' : 'listItem';
    return ({ tr, commands }) => {
        const selection = tr.selection;
        if (!(selection instanceof CellSelection)) return commands.toggleList(type, item);

        const cells: { position: number; alreadyList: boolean }[] = [];
        selection.forEachCell((cell, position) => {
            cells.push({ position, alreadyList: cell.childCount === 1 && cell.firstChild?.type.name === type });
        });
        const unwrap = cells.every(({ alreadyList }) => alreadyList);
        const startStep = tr.steps.length;
        const fromOriginal = (position: number) => tr.mapping.slice(startStep).map(position);
        let nextNumber = 1;
        for (const { position, alreadyList } of cells) {
            const mapped = fromOriginal(position);
            const cell = tr.doc.nodeAt(mapped);
            if (!cell) continue;
            if (unwrap || !alreadyList) {
                tr.setSelection(
                    TextSelection.between(tr.doc.resolve(mapped + 1), tr.doc.resolve(mapped + cell.nodeSize - 1)),
                );
                commands.toggleList(type, item);
            }
            if (type === 'orderedList' && !unwrap) {
                tr.doc.nodeAt(mapped)?.forEach((node, offset) => {
                    if (node.type.name !== type) return;
                    tr.setNodeMarkup(mapped + offset + 1, undefined, { ...node.attrs, start: nextNumber });
                    nextNumber += node.childCount;
                });
            }
        }
        tr.setSelection(
            CellSelection.create(
                tr.doc,
                fromOriginal(selection.$anchorCell.pos),
                fromOriginal(selection.$headCell.pos),
            ),
        );
        return true;
    };
}

const NoteIndent = Extension.create({
    name: 'noteIndent',
    addGlobalAttributes() {
        return [
            {
                types: ['paragraph', 'heading'],
                attributes: {
                    indent: {
                        default: 0,
                        parseHTML: (element) =>
                            Math.min(8, Math.max(0, Number(element.getAttribute('data-indent')) || 0)),
                        renderHTML: (attributes) =>
                            attributes.indent > 0
                                ? {
                                      'data-indent': attributes.indent,
                                      style: `margin-inline-start: ${attributes.indent * 1.5}em`,
                                  }
                                : {},
                    },
                },
            },
        ];
    },
    addCommands() {
        const adjust =
            (delta: number): Command =>
            ({ tr, dispatch }) => {
                let changed = false;
                const adjustBlock = (node: Node, position: number) => {
                    if (!['paragraph', 'heading'].includes(node.type.name)) return;
                    const indent = Math.min(8, Math.max(0, (Number(node.attrs.indent) || 0) + delta));
                    if (indent === node.attrs.indent) return false;
                    changed = true;
                    if (dispatch) tr.setNodeMarkup(position, undefined, { ...node.attrs, indent });
                    return false;
                };
                const selection = tr.selection;
                if (selection instanceof CellSelection) {
                    selection.forEachCell((cell, position) => {
                        tr.doc.nodesBetween(position + 1, position + cell.nodeSize - 1, adjustBlock);
                    });
                } else tr.doc.nodesBetween(selection.from, selection.to, adjustBlock);
                return changed;
            };
        return { indentNote: () => adjust(1), outdentNote: () => adjust(-1) };
    },
    addKeyboardShortcuts() {
        return {
            Tab: () => {
                if (this.editor.isActive('table')) return false;
                const type = this.editor.isActive('taskItem') ? 'taskItem' : 'listItem';
                return this.editor.isActive(type)
                    ? this.editor.commands.sinkListItem(type)
                    : this.editor.commands.indentNote();
            },
            'Shift-Tab': () => {
                if (this.editor.isActive('table')) return false;
                const type = this.editor.isActive('taskItem') ? 'taskItem' : 'listItem';
                return this.editor.isActive(type)
                    ? this.editor.commands.liftListItem(type)
                    : this.editor.commands.outdentNote();
            },
        };
    },
});

export function noteExtensions() {
    return [
        StarterKit.configure({
            trailingNode: { notAfter: ['heading', 'blockquote', 'bulletList', 'orderedList', 'taskList'] },
            link: {
                openOnClick: false,
                protocols: ['irc', 'ircs', 'xmpp'],
                isAllowedUri: isSafeNoteLink,
                HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer nofollow' },
            },
        }),
        Highlight,
        NoteSyntaxHighlighting,
        NoteLinkUnderline,
        Subscript,
        Superscript,
        TaskList,
        TaskItem.extend({
            addNodeView() {
                return ReactNodeViewRenderer(NoteTaskItemView, { as: 'li' });
            },
        }).configure({ nested: true }),
        TableKit.configure({ table: { resizable: false } }),
        NoteTableEnter,
        NoteOrderedListDelete,
        NoteSelectAll,
        Image.extend({
            parseHTML() {
                return [
                    {
                        tag: 'img[src]',
                        getAttrs: (element) => (isSafeNoteImage(element.getAttribute('src') || '') ? null : false),
                    },
                ];
            },
        }).configure({ inline: true, allowBase64: false }),
        TextAlign.configure({ types: ['paragraph', 'heading', 'codeBlock'] }),
        NoteIndent,
    ];
}
