import { Extension } from '@tiptap/core';
import type { Command } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { TextSelection } from '@tiptap/pm/state';
import { isInTable, selectedRect } from '@tiptap/pm/tables';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { isSafeNoteLink, isSafeNoteImage, MAX_NOTE_TABLE_ROWS } from './NoteEditor.model';

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        noteIndent: {
            indentNote: () => ReturnType;
            outdentNote: () => ReturnType;
        };
    }
}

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
            ({ state, tr, dispatch }) => {
                let changed = false;
                state.doc.nodesBetween(state.selection.from, state.selection.to, (node, position) => {
                    if (!['paragraph', 'heading'].includes(node.type.name)) return;
                    const indent = Math.min(8, Math.max(0, (Number(node.attrs.indent) || 0) + delta));
                    if (indent === node.attrs.indent) return false;
                    changed = true;
                    if (dispatch) tr.setNodeMarkup(position, undefined, { ...node.attrs, indent });
                    return false;
                });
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
            link: {
                openOnClick: false,
                protocols: ['irc', 'ircs', 'xmpp'],
                isAllowedUri: isSafeNoteLink,
                HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer nofollow' },
            },
        }),
        Highlight,
        Subscript,
        Superscript,
        TaskList,
        TaskItem.configure({ nested: true }),
        TableKit.configure({ table: { resizable: false } }),
        NoteTableEnter,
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
