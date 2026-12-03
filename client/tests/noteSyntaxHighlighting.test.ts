import { getSchema } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';
import { noteExtensions } from 'components/NoteEditor/noteExtensions';
import { highlightNoteCode, NoteSyntaxHighlighting } from 'components/NoteEditor/noteSyntaxHighlighting';

describe('note syntax highlighting', () => {
    it.each([
        ['{"name": "workflow", "count": 2}', 'hljs-string'],
        ['<div class="box"><span>Text</span></div>', 'hljs-tag'],
        ['int main(void) { printf("Hi"); return 0; }', 'hljs-keyword'],
        ['def add(x, y):\n    return x + y', 'hljs-keyword'],
    ])('detects and highlights %s', (source, syntaxClass) => {
        const tokens = highlightNoteCode(source);
        expect(tokens.some((token) => token.className.includes(syntaxClass))).toBe(true);
        expect(tokens.every((token) => token.from >= 0 && token.to <= source.length)).toBe(true);
    });

    it('preserves literal markup and respects a saved plaintext language', () => {
        const source = '<p title="A & B">literal</p>';
        const tokens = highlightNoteCode(source, 'html');
        expect(tokens.map(({ from, to }) => source.slice(from, to))).toContain('"A & B"');
        expect(highlightNoteCode(source, 'plaintext')).toEqual([]);
    });

    it('decorates inline and block code without changing the saved document', () => {
        const schema = getSchema(noteExtensions());
        const syntaxPlugins = NoteSyntaxHighlighting.config.addProseMirrorPlugins!.call({} as never);
        const inlineCode = schema.text('return 42;', [schema.marks.code.create()]);
        const blockCode = schema.nodes.codeBlock.create({ language: 'json' }, schema.text('{"count": 2}'));
        const doc = schema.nodes.doc.create(null, [schema.nodes.paragraph.create(null, inlineCode), blockCode]);
        const state = EditorState.create({ doc, plugins: syntaxPlugins });
        expect(state.doc.toJSON()).toEqual(doc.toJSON());
        expect(
            syntaxPlugins[0]
                ?.getState(state)
                ?.find()
                .map(({ from, to }: { from: number; to: number }) => doc.textBetween(from, to)),
        ).toEqual(expect.arrayContaining(['return', '42', '2']));
    });
});
