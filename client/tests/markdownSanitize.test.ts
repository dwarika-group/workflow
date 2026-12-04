import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { describe, expect, it } from 'vitest';
import { MARKDOWN_SANITIZE_SCHEMA } from 'components/MarkdownEditor/MarkdownEditor.model';

const render = (markdown: string, sanitize: boolean) =>
    renderToStaticMarkup(
        createElement(
            ReactMarkdown,
            {
                remarkPlugins: [remarkGfm],
                rehypePlugins: sanitize ? [rehypeRaw, [rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA]] : [rehypeRaw],
            },
            markdown,
        ),
    );
const safe = (markdown: string) => render(markdown, true);
const unsafe = (markdown: string) => render(markdown, false);

const KEPT_TAGS = ['table', 'th', 'td', 'li', 'h1', 'h2', 'h3', 'code', 'pre', 'strong', 'em', 'del', 'blockquote'];
const TOOLBAR_TAGS = ['u', 'mark', 'sup', 'sub', 'br'];

function profile(html: string) {
    const count = (tag: string) => (html.match(new RegExp(`<${tag}[\\s/>]`, 'g')) ?? []).length;
    return {
        text: html.replace(/<[^>]+>/g, ''),
        tags: Object.fromEntries([...KEPT_TAGS, ...TOOLBAR_TAGS, 'a', 'img', 'input'].map((t) => [t, count(t)])),
    };
}

describe('markdown rendering is sanitized', () => {
    it('drops an iframe, including its srcdoc', () => {
        const html = safe('hi <iframe srcdoc="<script>alert(document.domain)</script>"></iframe> there');
        expect(html).not.toMatch(/iframe|srcdoc|alert/i);
        expect(html).toContain('hi');
        expect(html).toContain('there');
    });

    it('drops elements that restyle the page or submit data', () => {
        const html = safe(
            [
                '<style>body{display:none}</style>',
                '<form action="https://evil.example"><input name="x"></form>',
                '<object data="x"></object><embed src="x"><link rel="stylesheet" href="x"><meta http-equiv="refresh" content="0">',
                '<script>alert(1)</script>',
            ].join('\n\n'),
        );
        for (const tag of ['<style', '<form', '<object', '<embed', '<link', '<meta', '<script']) {
            expect(html).not.toContain(tag);
        }
        expect(html).not.toContain('alert');
    });

    it('drops inline event handlers, style attributes and javascript links', () => {
        const html = safe(
            [
                '<img src="https://example.com/a.png" onerror="alert(1)" style="width:9999px">',
                '<div onclick="steal()" style="position:fixed">click</div>',
                '<a href="javascript:alert(1)">link</a>',
                '[md](javascript:alert(1))',
            ].join('\n\n'),
        );
        expect(html).not.toMatch(/onerror|onclick|style=|javascript:/i);
        expect(html).toContain('click');
    });

    it('keeps the tags the note toolbar writes', () => {
        const html = safe('H<sub>2</sub>O and x<sup>2</sup>, <u>underlined</u>, <mark>marked</mark> and a<br>break');
        for (const tag of ['<sub>', '<sup>', '<u>', '<mark>', '<br/>']) expect(html).toContain(tag);
    });

    it('keeps GitHub-flavoured markdown exactly as it rendered before', () => {
        const sample = [
            '# Heading',
            '',
            '| Left | Centre | Right |',
            '| :--- | :---: | ---: |',
            '| a | b | c |',
            '',
            '- [x] done',
            '- [ ] todo',
            '',
            '~~struck~~ **bold** *italic* `code`',
            '',
            '> quote',
            '',
            '```ts',
            'const a = 1;',
            '```',
            '',
            '[link](https://example.com) ![alt](https://example.com/a.png)',
        ].join('\n');
        expect(safe(sample)).toBe(unsafe(sample));
    });

    it('keeps every guide looking the same: same text, same formatting elements', { timeout: 30_000 }, () => {
        const dir = join(__dirname, '../src/features/guidebooks/assets');
        const guides = readdirSync(dir).filter((file) => file.endsWith('.md'));
        expect(guides.length).toBeGreaterThanOrEqual(10);
        for (const file of guides) {
            const markdown = readFileSync(join(dir, file), 'utf8');
            expect(profile(safe(markdown)), file).toEqual(profile(unsafe(markdown)));
        }
    });
});
