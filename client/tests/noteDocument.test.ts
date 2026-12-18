import { noteTaskState, toggleNoteTask } from 'components/NoteEditor/NoteTaskItem.model';
import { getSchema } from '@tiptap/core';
import type { JSONContent } from '@tiptap/core';
import { liftListItem } from '@tiptap/pm/schema-list';
import { history, undo } from '@tiptap/pm/history';
import { Fragment, Slice } from '@tiptap/pm/model';
import { EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';
import { importLegacyNote } from 'components/NoteEditor/legacyNote';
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
        const result = alignNewNoteBlocks([paste], state.apply(paste), 'left', state, 'right');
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

    it('inherits the previous line when it differs from the saved alignment', () => {
        const paragraph = schema.node('paragraph', { textAlign: 'left' }, schema.text('Previous line'));
        const doc = schema.node('doc', null, paragraph);
        const pos = paragraph.nodeSize - 1;
        const state = EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
        const split = state.tr.split(pos, 1, [{ type: schema.nodes.paragraph!, attrs: { textAlign: 'right' } }]);
        const next = state.apply(split);
        expect(alignNewNoteBlocks([split], next, 'right', state)?.doc.lastChild?.attrs.textAlign).toBe('left');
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

describe('legacy note import', () => {
    it('preserves mixed bullet and task groups, nested lists and loose task paragraphs', async () => {
        const doc = editorDocument(
            await importLegacyNote(
                [
                    '- before',
                    '- [x] done',
                    '  - nested bullet',
                    '  - [ ] nested task',
                    '- [ ] **todo**',
                    '',
                    '  second paragraph',
                    '',
                    '- after',
                ].join('\n'),
            ),
        );
        expect(doc.content.content.map((list) => list.type.name)).toEqual(['bulletList', 'taskList', 'bulletList']);
        expect(doc.child(0).textContent).toBe('before');
        expect(doc.child(2).textContent).toBe('after');
        const [done, todo] = doc.child(1).content.content;
        expect(done.attrs.checked).toBe(true);
        expect(done.child(0).textContent).toBe('done');
        expect(done.child(1).type.name).toBe('bulletList');
        expect(done.child(2).child(0).attrs.checked).toBe(false);
        expect(todo.attrs.checked).toBe(false);
        expect(todo.child(0).firstChild?.marks[0].type.name).toBe('bold');
        expect(todo.child(1).textContent).toBe('second paragraph');
    });

    it('keeps numbering when an ordered list resumes after a checkbox', async () => {
        const doc = editorDocument(await importLegacyNote('0. zero\n1. [x] checked\n2. two'));
        expect(doc.child(0).attrs.start).toBe(0);
        expect(doc.child(1).child(0).attrs.checked).toBe(true);
        expect(doc.child(2).attrs.start).toBe(2);
    });

    it('imports toolbar marks, code, quotes, breaks, inline images, and linked images', async () => {
        const source = [
            '###### Heading',
            '',
            '> **bold** *italic* ~~strike~~ <u>u</u> <mark>marked</mark> <sub>sub</sub> <sup>sup</sup>',
            '>',
            '> **`code`** and two  ',
            '> lines',
            '',
            'Text [![alt](/p.png "caption")](/ref "link title") end',
            '',
            '---',
            '',
            '```ts',
            '  const a = "<literal>";',
            '',
            '  // end',
            '```',
        ].join('\n');
        const doc = editorDocument(await importLegacyNote(source));
        expect(doc.content.content.map((node) => node.type.name)).toEqual([
            'heading',
            'blockquote',
            'paragraph',
            'horizontalRule',
            'codeBlock',
        ]);
        expect(doc.child(0).attrs.level).toBe(6);
        const quote = doc.child(1);
        expect(quote.child(0).content.content.flatMap((node) => node.marks.map((mark) => mark.type.name))).toEqual([
            'bold',
            'italic',
            'strike',
            'underline',
            'highlight',
            'subscript',
            'superscript',
        ]);
        expect(
            quote
                .child(1)
                .child(0)
                .marks.map((mark) => mark.type.name),
        ).toEqual(['code']);
        expect(quote.child(1).child(2).type.name).toBe('hardBreak');
        expect(quote.child(1).child(3).text).toBe('lines');
        const image = doc.child(2).child(1);
        expect(image.type.name).toBe('image');
        expect(image.attrs).toMatchObject({ src: '/p.png', alt: 'alt', title: 'caption' });
        expect(image.marks[0].attrs).toMatchObject({ href: '/ref', title: 'link title' });
        expect(doc.child(4).attrs.language).toBe('ts');
        expect(doc.child(4).textContent).toBe('  const a = "<literal>";\n\n  // end');
    });

    it('keeps safe table alignment, headings, blank cells and cell spans', async () => {
        const doc = editorDocument(
            await importLegacyNote(
                [
                    '|Left|Right|',
                    '|:--|--:|',
                    '|**one**||',
                    '',
                    '<table><tr><td colspan="2">merged</td></tr><tr><td>x</td><td>y</td></tr></table>',
                ].join('\n'),
            ),
        );
        const [header, row] = doc.child(0).content.content;
        expect(header.child(0).type.name).toBe('tableHeader');
        expect(header.child(0).attrs.align).toBe('left');
        expect(row.child(1).attrs.align).toBe('right');
        expect(row.child(1).child(0).textContent).toBe('');
        expect(row.child(0).child(0).child(0).marks[0].type.name).toBe('bold');
        expect(doc.child(1).child(0).child(0).attrs.colspan).toBe(2);
    });

    it('retains visible labels when legacy links or images have disallowed URLs', async () => {
        const doc = editorDocument(await importLegacyNote('[site](javascript:void) ![diagram](data:text/html,demo)'));
        expect(doc.textContent).toBe('site diagram');
        expect(doc.child(0).childCount).toBe(1);
        expect(doc.child(0).firstChild?.marks).toHaveLength(0);
    });

    it('accepts empty containers and separate paragraphs', async () => {
        const doc = editorDocument(await importLegacyNote('>\n\n<ul></ul>\n\nfirst\nsoft break\n\nsecond'));
        expect(doc.child(0).type.name).toBe('blockquote');
        expect(doc.child(0).child(0).type.name).toBe('paragraph');
        expect(doc.child(1).textContent).toBe('first soft break');
        expect(doc.child(2).textContent).toBe('second');
        expect(editorDocument(await importLegacyNote('')).textContent).toBe('');
    });
});

describe('note storage', () => {
    it('round trips through the mounted schema and stores document alignment', async () => {
        const document = editorDocument(await importLegacyNote('# Heading\n\n- [x] task')).toJSON();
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
    ])('preserves the literal source of a malformed document', async (content) => {
        const raw = serializeNote(content, 'right');
        expect(readNoteEnvelope(raw)).toBeNull();
        expect(editorDocument(await importLegacyNote(raw)).textContent).toBe(raw);
    });

    it('preserves unknown versions, malformed envelopes and arbitrary JSON literally', async () => {
        for (const source of [
            serializeNote(emptyNoteDocument(), 'right').replace('"version":1', '"version":2'),
            ' \n{"format":"workflow.note","content":"**hello** <u>there</u>"',
            '{"example":"<b>**important**</b>"}',
            '["<b>value</b>"]',
        ]) {
            expect(readNoteEnvelope(source)).toBeNull();
            expect(editorDocument(await importLegacyNote(source)).textContent).toBe(source);
        }
        const markdown = editorDocument(await importLegacyNote('[label](/path)'));
        expect(markdown.child(0).child(0).marks[0].attrs.href).toBe('/path');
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
