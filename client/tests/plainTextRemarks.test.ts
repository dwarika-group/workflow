import { createElement } from 'react';
import type { ComponentProps, KeyboardEvent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import PlainTextEditor from 'components/PlainTextEditor/PlainTextEditor';

type Props = ComponentProps<typeof PlainTextEditor>;
const render = (props: Partial<Props> = {}) =>
    renderToStaticMarkup(
        createElement(PlainTextEditor, {
            content: '',
            ...props,
        }),
    );

describe('plain text remarks', () => {
    it('shows Markdown punctuation literally and preserves its line breaks', () => {
        const text = '# Heading\n**bold** and [link](https://example.com)\n- [ ] Task\n  indented';
        const html = render({ content: text, readOnly: true });
        expect(html).toContain(text);
        expect(html).not.toMatch(/<h1\b|<strong\b|<a\b|<input\b/);
        expect(html).toContain('white-space:pre-wrap');
    });

    it('escapes markup instead of rendering it as HTML', () => {
        const html = render({ content: '<script>alert("x")</script><b>literal</b>', readOnly: true });
        expect(html).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&lt;b&gt;literal&lt;/b&gt;');
        expect(html).not.toContain('<script>');
        expect(html).not.toContain('<b>');
    });

    it('uses a normal textarea with the remarks length limit and the literal original text', () => {
        const html = render({ content: '- first\n**literal**', focused: true, maxLength: 1000 });
        expect(html).toMatch(/<textarea\b[^>]*aria-label="Remarks"[^>]*maxLength="1000"/);
        expect(html).toContain('>- first\n**literal**</textarea>');
    });

    it('passes text changes through without interpreting or transforming them', () => {
        const onChange = vi.fn();
        const editor = PlainTextEditor({ content: '', focused: true, onChange });
        editor.props.onChange({ target: { value: '* plain\n1. plain' } });
        expect(onChange).toHaveBeenCalledExactlyOnceWith('* plain\n1. plain');
    });

    it('lets Enter insert only the browser newline, without Markdown list continuation', () => {
        const onChange = vi.fn();
        const editor = PlainTextEditor({ content: '- first', focused: true, onChange });
        const event = { key: 'Enter', preventDefault: vi.fn(), stopPropagation: vi.fn() };
        editor.props.onKeyDown(event);
        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(event.stopPropagation).not.toHaveBeenCalled();
        expect(onChange).not.toHaveBeenCalled();
    });

    it('keeps Escape blur behavior so existing debounced saving still runs', () => {
        const editor = PlainTextEditor({ content: 'remark', focused: true });
        const event = { key: 'Escape', stopPropagation: vi.fn(), currentTarget: { blur: vi.fn() } };
        editor.props.onKeyDown(event);
        expect(event.stopPropagation).toHaveBeenCalledOnce();
        expect(event.currentTarget.blur).toHaveBeenCalledOnce();
    });

    it('prevents preview editing when permissions make the cell read-only', () => {
        const onEnterEdit = vi.fn();
        const editor = PlainTextEditor({ content: 'remark', focused: true, readOnly: true, onEnterEdit });
        expect(editor.props.component).not.toBe('textarea');
        expect(editor.props.onClick).toBeUndefined();
        expect(editor.props.onKeyDown).toBeUndefined();
        expect(editor.props.tabIndex).toBeUndefined();
        expect(onEnterEdit).not.toHaveBeenCalled();
    });

    it('allows keyboard entry into editable remarks and displays the empty placeholder', () => {
        const onEnterEdit = vi.fn();
        const editor = PlainTextEditor({ content: '', onEnterEdit, placeholder: 'No remarks yet' });
        expect(editor.props.tabIndex).toBe(0);
        const event = { key: 'Enter', preventDefault: vi.fn() };
        editor.props.onKeyDown(event as unknown as KeyboardEvent<HTMLDivElement>);
        expect(onEnterEdit).toHaveBeenCalledOnce();
        expect(event.preventDefault).toHaveBeenCalledOnce();
        expect(render({ placeholder: 'No remarks yet' })).toContain('No remarks yet');
    });
});
