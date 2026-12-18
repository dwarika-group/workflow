import { noteTaskState, toggleNoteTask } from 'components/NoteEditor/NoteTaskItem.model';
import { getSchema } from '@tiptap/core';
import type { JSONContent } from '@tiptap/core';
import { liftListItem } from '@tiptap/pm/schema-list';
import { history, undo } from '@tiptap/pm/history';
import { Fragment, Slice } from '@tiptap/pm/model';
import { AllSelection, EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';
import { emptyNoteDocument, readNoteEnvelope, serializeNote } from 'components/NoteEditor/noteDocument';
import { noteExtensions } from 'components/NoteEditor/noteExtensions';
import { readNoteAlignment } from 'components/NoteEditor/noteFormat';
import {
    alignCurrentNoteBlock,
    alignNewNoteBlocks,
    continueOrderedNoteLists,
    noteContentForEditing,
    removeEmptyMiddleOrderedItem,
    selectNoteSection,
} from 'components/NoteEditor/NoteEditor.model';

const schema = getSchema(noteExtensions());
function editorDocument(content: JSONContent) {
    const document = schema.nodeFromJSON(content);
    document.check();
    return document;
}

it('adds an editable paragraph after a saved trailing code block exactly once', () => {
    const code = { type: 'codeBlock', content: [{ type: 'text', text: 'const value = 1;' }] };
    const saved = { type: 'doc', content: [code] };
    const forEditing = noteContentForEditing(saved);
    expect(forEditing.content).toEqual([code, { type: 'paragraph' }]);
    expect(noteContentForEditing(forEditing)).toBe(forEditing);
    expect(saved.content).toEqual([code]);
    const doc = editorDocument(forEditing);
    expect(TextSelection.atEnd(doc).$head.parent.type.name).toBe('paragraph');
});

describe('note paragraph alignment', () => {
    it.each([null, 'right'])('uses the saved alignment for pasted lines with clipboard alignment %s', (textAlign) => {
        const before = schema.node('paragraph', { textAlign: 'center' }, schema.text('Keep'));
        const empty = schema.node('paragraph', { textAlign: 'right' });
        const after = schema.node('paragraph', { textAlign: 'justify' }, schema.text('Also keep'));
        const doc = schema.node('doc', null, [before, empty, after]);
        const state = EditorState.create({ doc, selection: TextSelection.create(doc, before.nodeSize + 1) });
        const paragraphs = ['One', 'Two'].map((text) => schema.node('paragraph', { textAlign }, schema.text(text)));
        const paste = state.tr
            .replaceSelection(new Slice(Fragment.fromArray(paragraphs), 1, 1))
            .setMeta('uiEvent', 'paste');
        const result = alignNewNoteBlocks([paste], state.apply(paste), 'left', state);
        expect(result?.doc.content.content.map((node) => [node.textContent, node.attrs.textAlign])).toEqual([
            ['Keep', 'center'],
            ['One', 'left'],
            ['Two', 'left'],
            ['Also keep', 'justify'],
        ]);
    });

    it('uses the saved alignment when pasted text replaces a whole line', () => {
        const paragraph = schema.node('paragraph', { textAlign: 'right' }, schema.text('Old line'));
        const doc = schema.node('doc', null, paragraph);
        const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1, paragraph.nodeSize - 1) });
        const paste = state.tr.replaceSelectionWith(schema.text('New line')).setMeta('uiEvent', 'paste');
        expect(alignNewNoteBlocks([paste], state.apply(paste), 'left', state)?.doc.firstChild?.attrs.textAlign).toBe(
            'left',
        );
    });

    it('keeps the alignment of a line moved down by Enter at its start', () => {
        const paragraph = schema.node('paragraph', { textAlign: 'right' }, schema.text('Moved line'));
        const doc = schema.node('doc', null, paragraph);
        const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1) });
        const split = state.tr.split(1);
        const update = alignNewNoteBlocks([split], state.apply(split), 'left', state);
        expect(update?.doc.lastChild?.attrs.textAlign ?? 'right').toBe('right');
        expect(update?.doc.lastChild?.textContent ?? 'Moved line').toBe('Moved line');
    });

    it('uses the chosen alignment once text is typed into an empty line', () => {
        const filled = schema.node('paragraph', { textAlign: 'right' }, schema.text('Filled'));
        const empty = schema.node('paragraph', { textAlign: 'right' });
        const doc = schema.node('doc', null, [filled, empty]);
        const state = EditorState.create({ doc, selection: TextSelection.create(doc, filled.nodeSize + 1) });
        const typed = state.tr.insertText('new');
        const update = alignNewNoteBlocks([typed], state.apply(typed), 'center', state);
        expect(update?.doc.content.content.map((node) => node.attrs.textAlign)).toEqual(['right', 'center']);
    });

    it('uses the chosen alignment when typing replaces every line', () => {
        const doc = schema.node('doc', null, [
            schema.node('paragraph', { textAlign: 'right' }, schema.text('One')),
            schema.node('paragraph', { textAlign: 'right' }, schema.text('Two')),
        ]);
        const state = EditorState.create({ doc, selection: new AllSelection(doc) });
        const typed = state.tr.insertText('z');
        const update = alignNewNoteBlocks([typed], state.apply(typed), 'left', state);
        expect(update?.doc.content.content.map((node) => [node.textContent, node.attrs.textAlign])).toEqual([
            ['z', 'left'],
        ]);
    });

    it('keeps the alignment of a line turned into a heading or typed into', () => {
        const paragraph = schema.node('paragraph', { textAlign: 'right' }, schema.text('Title'));
        const doc = schema.node('doc', null, paragraph);
        const state = EditorState.create({ doc, selection: TextSelection.create(doc, 3) });
        const heading = state.tr.setBlockType(1, 1, schema.nodes.heading!, { level: 2, textAlign: 'right' });
        expect(alignNewNoteBlocks([heading], state.apply(heading), 'left', state)).toBeNull();
        const typed = state.tr.insertText('x');
        expect(alignNewNoteBlocks([typed], state.apply(typed), 'left', state)).toBeNull();
    });

    it('aligns only the paragraph at the cursor, even with a selection across paragraphs', () => {
        const first = schema.node('paragraph', { textAlign: 'left' }, schema.text('First'));
        const last = schema.node('paragraph', null, schema.text('Last'));
        const doc = schema.node('doc', null, [first, last]);
        const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1, first.nodeSize + 2) });
        const transaction = state.tr;
        alignCurrentNoteBlock(transaction, 'right');
        expect(transaction.doc.firstChild).toBe(first);
        expect(transaction.doc.lastChild?.attrs.textAlign).toBe('right');
    });

    it('uses the chosen alignment for a new line while keeping the previous paragraph alignment', () => {
        const paragraph = schema.node('paragraph', { textAlign: 'left' }, schema.text('Previous line'));
        const state = EditorState.create({ doc: schema.node('doc', null, paragraph) });
        const split = state.tr.split(paragraph.nodeSize - 1);
        const update = alignNewNoteBlocks([split], state.apply(split), 'right');
        expect(update?.doc.firstChild?.attrs.textAlign).toBe('left');
        expect(update?.doc.lastChild?.attrs.textAlign).toBe('right');
    });

    it('uses the chosen alignment for a new line even when the previous line differs', () => {
        const paragraph = schema.node('paragraph', { textAlign: 'left' }, schema.text('Previous line'));
        const doc = schema.node('doc', null, paragraph);
        const pos = paragraph.nodeSize - 1;
        const state = EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
        const split = state.tr.split(pos, 1, [{ type: schema.nodes.paragraph!, attrs: { textAlign: 'right' } }]);
        const next = state.apply(split);
        const update = alignNewNoteBlocks([split], next, 'center', state);
        expect(update?.doc.firstChild?.attrs.textAlign).toBe('left');
        expect(update?.doc.lastChild?.attrs.textAlign).toBe('center');
    });

    it('repairs a split numbered list after removal without joining unrelated lists', () => {
        const list = (texts: string[]) =>
            schema.node(
                'orderedList',
                null,
                texts.map((text) => schema.node('listItem', null, schema.node('paragraph', null, schema.text(text)))),
            );
        const gap = schema.node('paragraph');
        const original = list(['First', 'Remove this item and continue the count', 'Last']);
        const doc = schema.node('doc', null, [original, gap, list(['Separate 1']), gap, list(['Separate 2'])]);
        const state = EditorState.create({ doc, selection: TextSelection.create(doc, 5) });
        const removal = state.tr.replaceWith(0, original.nodeSize, [list(['First']), gap, list(['Last'])]);
        const update = continueOrderedNoteLists([removal], state, state.apply(removal));
        expect(update?.doc.firstChild?.childCount).toBe(2);
        expect(update?.doc.childCount).toBe(5);
    });
});

describe('selecting a note section', () => {
    const paragraph = (text: string) => schema.node('paragraph', null, schema.text(text));
    const divider = schema.node('horizontalRule');
    const first = paragraph('First');
    const middle = paragraph('Middle');
    const last = paragraph('Last');
    const doc = schema.node('doc', null, [first, divider, middle, divider, last]);
    const startOfMiddle = first.nodeSize + divider.nodeSize + 1;

    it('selects the current section and stays in it on subsequent presses', () => {
        const state = EditorState.create({ doc, selection: TextSelection.create(doc, startOfMiddle + 1) });
        const selected = selectNoteSection(state)!;
        expect(selected.selection.content().content.textBetween(0, selected.selection.content().content.size)).toBe(
            'Middle',
        );
        expect(selectNoteSection(state.apply(selected))?.selection.eq(selected.selection)).toBe(true);
    });

    it('uses the section after a selected divider', () => {
        const state = EditorState.create({ doc, selection: NodeSelection.create(doc, first.nodeSize) });
        expect(selectNoteSection(state)?.selection.from).toBe(startOfMiddle);
    });

    it('does not cross consecutive dividers when the intervening section is empty', () => {
        const doc = schema.node('doc', null, [first, divider, divider, last]);
        const state = EditorState.create({ doc, selection: NodeSelection.create(doc, first.nodeSize) });
        expect(selectNoteSection(state)?.selectionSet).toBe(false);
    });

    it('defers to normal select-all when the note has no divider', () => {
        const state = EditorState.create({ doc: schema.node('doc', null, [first, last]) });
        expect(selectNoteSection(state)).toBeUndefined();
    });

    describe('inside a table cell', () => {
        const paragraph = (text: string) => schema.node('paragraph', null, schema.text(text));
        const cell = (...texts: string[]) => schema.node('tableCell', null, texts.map(paragraph));
        const table = schema.node('table', null, [
            schema.node('tableRow', null, [cell('Left'), cell('Cell one', 'Cell two')]),
            schema.node('tableRow', null, [cell('Below'), cell('Corner')]),
        ]);
        const cellText = (state: EditorState) => {
            const content = state.selection.content().content;
            return content.textBetween(0, content.size, '|');
        };
        const cursorIn = (doc: ReturnType<typeof editorDocument>, text: string) => {
            let at = -1;
            doc.descendants((node, position) => {
                if (at < 0 && node.isText && node.text === text) at = position + 1;
            });
            return at;
        };

        it.each([
            ['without a divider', [table]],
            ['with dividers around the table', [first, divider, table, divider, last]],
        ])('selects only the text of the current cell %s', (_, blocks) => {
            const doc = schema.node('doc', null, blocks);
            const state = EditorState.create({ doc, selection: TextSelection.create(doc, cursorIn(doc, 'Cell two')) });
            const selected = state.apply(selectNoteSection(state)!);
            expect(cellText(selected)).toBe('Cell one|Cell two');
            expect(selectNoteSection(selected)?.selection.eq(selected.selection)).toBe(true);
        });

        it('keeps a selection inside the cell when part of its text is already selected', () => {
            const doc = schema.node('doc', null, [table]);
            const at = cursorIn(doc, 'Corner');
            const state = EditorState.create({ doc, selection: TextSelection.create(doc, at, at + 3) });
            expect(cellText(state.apply(selectNoteSection(state)!))).toBe('Corner');
        });
    });
});

describe('removing a numbered note item', () => {
    it('removes the empty middle item without splitting the list or losing its numbering', () => {
        const item = (text?: string) =>
            schema.node('listItem', null, schema.node('paragraph', null, text ? schema.text(text) : undefined));
        const first = item('First');
        const list = schema.node('orderedList', { start: 1 }, [first, item(), item('Third'), item('Fourth')]);
        const doc = schema.node('doc', null, list);
        const state = EditorState.create({
            doc,
            selection: TextSelection.create(doc, first.nodeSize + 3),
            plugins: [history()],
        });

        let lifted = state;
        liftListItem(schema.nodes.listItem!)(state, (tr) => {
            lifted = state.apply(tr);
        });
        expect(lifted.doc.content.content.map((node) => node.type.name)).toEqual([
            'orderedList',
            'paragraph',
            'orderedList',
        ]);
        expect(lifted.doc.content.size).toBe(state.doc.content.size);

        const removal = removeEmptyMiddleOrderedItem(state);
        expect(removal).not.toBeNull();
        const next = state.apply(removal!);
        expect(next.doc.childCount).toBe(1);
        expect(next.doc.firstChild?.attrs.start).toBe(1);
        expect(next.doc.firstChild?.content.content.map((node) => node.textContent)).toEqual([
            'First',
            'Third',
            'Fourth',
        ]);
        expect(next.selection.$head.parent.textContent).toBe('Third');
        expect(undo(next, (tr) => expect(next.apply(tr).doc.eq(doc)).toBe(true))).toBe(true);
    });

    it('leaves leading and trailing empty items available for the editor’s normal list behavior', () => {
        const doc = editorDocument({
            type: 'doc',
            content: [
                {
                    type: 'orderedList',
                    content: [
                        { type: 'listItem', content: [{ type: 'paragraph' }] },
                        {
                            type: 'listItem',
                            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Keep' }] }],
                        },
                        { type: 'listItem', content: [{ type: 'paragraph' }] },
                    ],
                },
            ],
        });
        const list = doc.firstChild!;
        for (const pos of [3, 3 + list.child(0).nodeSize + list.child(1).nodeSize]) {
            const state = EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
            expect(removeEmptyMiddleOrderedItem(state)).toBeNull();
        }
    });
});

describe('note storage', () => {
    it('round trips through the mounted schema and stores document alignment', () => {
        const document = editorDocument({
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Heading' }] },
                {
                    type: 'taskList',
                    content: [
                        {
                            type: 'taskItem',
                            attrs: { checked: true },
                            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'task' }] }],
                        },
                    ],
                },
            ],
        }).toJSON();
        const raw = serializeNote(document, 'center');
        expect(readNoteAlignment(raw)).toBe('center');
        expect(readNoteEnvelope(raw)).toMatchObject({ version: 1, alignment: 'center', content: document });
        expect(readNoteEnvelope(raw)).toEqual(readNoteEnvelope('  ' + raw));
        expect(readNoteAlignment('plain')).toBeUndefined();
    });

    it('outputs only schema attributes and pins link target and rel', () => {
        const raw = serializeNote(
            {
                type: 'doc',
                content: [
                    {
                        type: 'paragraph',
                        attrs: { indent: 3 },
                        content: [
                            {
                                type: 'text',
                                text: 'link',
                                marks: [
                                    {
                                        type: 'link',
                                        attrs: {
                                            href: '/docs',
                                            underlined: false,
                                            target: 'elsewhere',
                                            rel: 'opener',
                                            title: 'Docs',
                                            class: 'hidden',
                                            onclick: 'hello',
                                        },
                                    },
                                ],
                            },
                        ],
                    },
                ],
            },
            'left',
        );
        const decoded = readNoteEnvelope(raw)!;
        const paragraph = decoded.content.content![0];
        expect(paragraph.attrs?.indent).toBe(3);
        expect(paragraph.content![0].marks![0].attrs).toEqual({
            href: '/docs',
            underlined: false,
            title: 'Docs',
            target: '_blank',
            rel: 'noopener noreferrer nofollow',
            class: null,
        });
    });

    it.each([
        { type: 'doc', content: [] },
        { type: 'doc', content: [{ type: 'futureNode' }] },
        { type: 'doc', content: [{ type: 'text', text: 'misplaced' }] },
        { type: 'doc', content: [{ type: 'paragraph', text: 'otherwise lost' }] },
        {
            type: 'doc',
            content: [
                {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'one', content: [{ type: 'text', text: 'two' }] }],
                },
            ],
        },
        {
            type: 'doc',
            content: [{ type: 'codeBlock', content: [{ type: 'text', text: 'a', marks: [{ type: 'italic' }] }] }],
        },
        { type: 'doc', content: [{ type: 'paragraph', attrs: { indent: ['untrusted'] } }] },
        {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'image', attrs: { src: 'javascript:void' } }] }],
        },
        {
            type: 'doc',
            content: [
                {
                    type: 'paragraph',
                    content: [
                        { type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'data:text/html,x' } }] },
                    ],
                },
            ],
        },
        {
            type: 'doc',
            content: [
                {
                    type: 'table',
                    content: [
                        {
                            type: 'tableRow',
                            content: [{ type: 'tableCell', attrs: { colspan: 1e9 }, content: [{ type: 'paragraph' }] }],
                        },
                    ],
                },
            ],
        },
    ])('rejects a malformed document', (content) => {
        expect(readNoteEnvelope(serializeNote(content, 'right'))).toBeNull();
    });

    it('rejects unknown versions, malformed envelopes, arbitrary JSON and plain text', () => {
        for (const source of [
            serializeNote(emptyNoteDocument(), 'right').replace('"version":1', '"version":2'),
            ' \n{"format":"workflow.note","content":"**hello** <u>there</u>"',
            '{"example":"<b>**important**</b>"}',
            '["<b>value</b>"]',
            '# plain markdown',
        ]) {
            expect(readNoteEnvelope(source)).toBeNull();
        }
    });
});

describe('nested Note checkboxes', () => {
    const task = (label: string, checked: boolean, children: JSONContent[] = []): JSONContent => ({
        type: 'taskItem',
        attrs: { checked },
        content: [
            { type: 'paragraph', content: [{ type: 'text', text: label }] },
            ...(children.length ? [{ type: 'taskList', content: children }] : []),
        ],
    });
    const note = () =>
        editorDocument({
            type: 'doc',
            content: [
                {
                    type: 'taskList',
                    content: [
                        task('Parent', false, [
                            task('Child one', false),
                            task('Child two', false, [task('Grandchild', true)]),
                        ]),
                        task('Unrelated', false),
                    ],
                },
            ],
        });
    const statuses = (doc: ReturnType<typeof note>) => {
        const states: string[] = [];
        doc.descendants((item) => {
            if (item.type.name === 'taskItem') states.push(noteTaskState(item));
        });
        return states;
    };
    it('shows mixed parents and applies a parent toggle to every nested item in one undo step', () => {
        const state = EditorState.create({ doc: note(), plugins: [history()] });
        expect(statuses(state.doc)).toEqual(['mixed', 'unchecked', 'checked', 'checked', 'unchecked']);
        const check = state.tr;
        expect(toggleNoteTask(check, 1, true)).toBe(true);
        const checked = state.apply(check);
        expect(statuses(checked.doc)).toEqual(['checked', 'checked', 'checked', 'checked', 'unchecked']);

        const clear = checked.tr;
        toggleNoteTask(clear, 1, false);
        expect(statuses(clear.doc)).toEqual(Array(5).fill('unchecked'));

        expect(
            undo(checked, (tr) => {
                expect(statuses(tr.doc)).toEqual(statuses(state.doc));
            }),
        ).toBe(true);
    });

    it('updates ancestors when a child changes without affecting siblings', () => {
        const state = EditorState.create({ doc: note() });
        let childPosition = -1;
        state.doc.descendants((item, pos) => {
            if (item.type.name === 'taskItem' && item.firstChild?.textContent === 'Child one') childPosition = pos;
        });
        const check = state.tr;
        expect(toggleNoteTask(check, childPosition, true)).toBe(true);
        expect(statuses(check.doc)).toEqual(['checked', 'checked', 'checked', 'checked', 'unchecked']);
        expect(check.doc.nodeAt(1)?.attrs.checked).toBe(true);
    });
});
