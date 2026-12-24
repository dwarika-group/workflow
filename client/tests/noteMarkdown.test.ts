import { getSchema } from '@tiptap/core';
import type { JSONContent } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';
import { alignNewNoteBlocks } from 'components/NoteEditor/NoteEditor.model';
import { noteExtensions } from 'components/NoteEditor/noteExtensions';
import {
    hasPastedAlignment,
    looksLikeMarkdown,
    markdownToNoteContent,
    pastedMarkdownSlice,
} from 'components/NoteEditor/noteMarkdown';

const schema = getSchema(noteExtensions());

describe('looksLikeMarkdown', () => {
    it.each([
        '- one\n- two',
        '1. first\n2. second',
        '- [ ] task',
        '# Title',
        'use **bold** here',
        'an *italic* word',
        'a | b\n--- | ---\n1 | 2',
        '---',
        '==marked==',
        '++under++',
        'x^2^',
        'H~2~O',
        '<u>under</u>',
        '<p align="center">Middle</p>',
    ])('detects %j', (text) => expect(looksLikeMarkdown(text)).toBe(true));

    it.each([
        'plain sentence',
        'line one\nline two',
        'snake_case and 3 * 4 * 5',
        'https://example.com',
        '~/notes and ~/docs',
    ])('leaves %j as plain text', (text) => expect(looksLikeMarkdown(text)).toBe(false));
});

describe('markdownToNoteContent', () => {
    it('converts bullet, numbered and task lists', () => {
        expect(markdownToNoteContent('- one\n- two\n\n3. three\n4. four\n\n- [x] done\n- [ ] todo')).toEqual([
            {
                type: 'bulletList',
                content: [
                    { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }] },
                    { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'two' }] }] },
                ],
            },
            {
                type: 'orderedList',
                attrs: { start: 3 },
                content: [
                    { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'three' }] }] },
                    { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'four' }] }] },
                ],
            },
            {
                type: 'taskList',
                content: [
                    {
                        type: 'taskItem',
                        attrs: { checked: true },
                        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'done' }] }],
                    },
                    {
                        type: 'taskItem',
                        attrs: { checked: false },
                        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'todo' }] }],
                    },
                ],
            },
        ]);
    });

    it('keeps inline styles, safe links and line breaks', () => {
        expect(
            markdownToNoteContent('**bold** `code` [site](https://example.com) [bad](javascript:alert(1))\nnext'),
        ).toEqual([
            {
                type: 'paragraph',
                content: [
                    { type: 'text', text: 'bold', marks: [{ type: 'bold' }] },
                    { type: 'text', text: ' ' },
                    { type: 'text', text: 'code', marks: [{ type: 'code' }] },
                    { type: 'text', text: ' ' },
                    { type: 'text', text: 'site', marks: [{ type: 'link', attrs: { href: 'https://example.com/' } }] },
                    { type: 'text', text: ' ' },
                    { type: 'text', text: 'bad' },
                    { type: 'hardBreak' },
                    { type: 'text', text: 'next' },
                ],
            },
        ]);
    });
});

const marked = (text: string, ...marks: string[]): JSONContent => ({
    type: 'text',
    text,
    marks: marks.map((type) => ({ type })),
});
const firstLine = (markdown: string) => markdownToNoteContent(markdown)[0];

describe('toolbar formats without standard Markdown syntax', () => {
    it.each([
        ['==marked==', 'highlight'],
        ['<mark>marked</mark>', 'highlight'],
        ['++marked++', 'underline'],
        ['<u>marked</u>', 'underline'],
        ['<ins>marked</ins>', 'underline'],
        ['^marked^', 'superscript'],
        ['<sup>marked</sup>', 'superscript'],
        ['~marked~', 'subscript'],
        ['<sub>marked</sub>', 'subscript'],
        ['~~marked~~', 'strike'],
        ['*marked*', 'italic'],
        ['<strong>marked</strong>', 'bold'],
    ])('reads %j as %s', (markdown, mark) => {
        expect(firstLine(markdown)).toEqual({ type: 'paragraph', content: [marked('marked', mark)] });
    });

    it('nests extra marks inside standard ones', () => {
        expect(firstLine('**H~2~O ==hot==**')).toEqual({
            type: 'paragraph',
            content: [
                marked('H', 'bold'),
                marked('2', 'bold', 'subscript'),
                marked('O ', 'bold'),
                marked('hot', 'bold', 'highlight'),
            ],
        });
    });

    it.each([
        ['<p align="center">Middle</p>', 'paragraph', 'center'],
        ['<p style="text-align: justify">Middle</p>', 'paragraph', 'justify'],
        ['<center>Middle</center>', 'paragraph', 'center'],
        ['<h2 align="right">Middle</h2>', 'heading', 'right'],
        ['<div align="center">\n\nMiddle\n\n</div>', 'paragraph', 'center'],
    ])('aligns %j', (markdown, type, textAlign) => {
        expect(firstLine(markdown)).toMatchObject({ type, attrs: { textAlign } });
    });

    it('aligns table columns from the divider row', () => {
        const table = firstLine('| a | b | c |\n| :- | :-: | -: |\n| 1 | 2 | 3 |');
        expect(table.content?.[1]?.content?.map((cell) => cell.content?.[0]?.attrs?.textAlign)).toEqual([
            'left',
            'center',
            'right',
        ]);
    });

    it('reads unfenced indented lines as indented paragraphs and fenced code as a code block', () => {
        expect(markdownToNoteContent('# Notes\n\n    first\n        **second**\n\n```\ncode\n```')).toEqual([
            { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Notes' }] },
            { type: 'paragraph', attrs: { indent: 1 }, content: [{ type: 'text', text: 'first' }] },
            { type: 'paragraph', attrs: { indent: 2 }, content: [marked('second', 'bold')] },
            { type: 'codeBlock', attrs: { language: null }, content: [{ type: 'text', text: 'code' }] },
        ]);
    });

    it.each(['# Heading', '###### Heading'])('keeps heading level from %j', (markdown) => {
        expect(firstLine(markdown)).toMatchObject({ type: 'heading', attrs: { level: markdown.indexOf(' ') } });
    });

    it('converts quotes and dividers', () => {
        expect(markdownToNoteContent('> quoted\n\n***').map((node) => node.type)).toEqual([
            'blockquote',
            'horizontalRule',
        ]);
    });
});

describe('pastedMarkdownSlice', () => {
    it('merges repeated marks instead of rejecting the paste', () => {
        const slice = pastedMarkdownSlice('<b>**twice**</b> and **`code`**', schema)!;
        const line = slice.content.firstChild!;
        expect(line.firstChild!.marks.map((mark) => mark.type.name)).toEqual(['bold']);
        expect(line.lastChild!.marks.map((mark) => mark.type.name)).toEqual(['code']);
    });

    it('keeps explicit Markdown alignment over the last alignment choice', () => {
        const slice = pastedMarkdownSlice('<p align="center">Middle</p>\n\nPlain', schema)!;
        const before = EditorState.create({ schema });
        const pasted = before.tr.replace(0, before.doc.content.size, slice);
        const after = before.apply(pasted);
        const update = alignNewNoteBlocks([pasted], after, 'right', before, hasPastedAlignment);
        const blocks = (update ? after.apply(update) : after).doc;
        expect([blocks.child(0).attrs.textAlign, blocks.child(1).attrs.textAlign]).toEqual(['center', 'right']);
    });

    it('builds a valid slice for nested lists, headings, code and tables', () => {
        const slice = pastedMarkdownSlice(
            '# Plan\n\n- parent\n  - child\n\n```ts\nconst a = 1;\n```\n\n| a | b |\n| - | - |\n| 1 | 2 |',
            schema,
        );
        expect(slice?.content.toJSON()?.map((node: { type: string }) => node.type)).toEqual([
            'heading',
            'bulletList',
            'codeBlock',
            'table',
        ]);
    });

    it('opens a single paragraph so it joins the line being pasted into', () => {
        const slice = pastedMarkdownSlice('some **bold** text', schema)!;
        expect(slice.openStart).toBe(1);
        expect(slice.openEnd).toBe(1);
    });

    it('leaves plain text to the default paste', () => {
        expect(pastedMarkdownSlice('just words\nmore words', schema)).toBeNull();
    });
});
