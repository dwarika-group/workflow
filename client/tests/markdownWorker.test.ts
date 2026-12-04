import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import type { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MarkdownBody from 'components/MarkdownEditor/MarkdownBody';
import { MARKDOWN_SANITIZE_SCHEMA, parseMarkdown, transformUrl } from 'components/MarkdownEditor/markdownPipeline';
import { renderMarkdownTree } from 'components/MarkdownEditor/markdownRender';
import type { MarkdownWorkerResponse } from 'components/MarkdownEditor/MarkdownEditor.types';

const components = {
    input: ({ checked }: { checked?: boolean }) =>
        createElement('input', { type: 'checkbox', checked: !!checked, disabled: true, readOnly: true }),
    a: ({ children }: { children?: ReactNode }) => createElement('a', { style: { pointerEvents: 'none' } }, children),
    table: ({ children }: { children?: ReactNode }) => createElement('table', { style: { borderRadius: 4 } }, children),
} as Components;

const reference = (markdown: string) =>
    renderToStaticMarkup(
        createElement(
            ReactMarkdown,
            {
                remarkPlugins: [remarkGfm],
                rehypePlugins: [rehypeRaw, [rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA]],
                components,
            },
            markdown,
        ),
    );

const viaTree = (markdown: string) => renderToStaticMarkup(renderMarkdownTree(parseMarkdown(markdown), components));

const viaWorkerRoundTrip = (markdown: string) =>
    renderToStaticMarkup(renderMarkdownTree(structuredClone(parseMarkdown(markdown)), components));

const guidesDir = join(__dirname, '../src/features/guidebooks/assets');
const guides = readdirSync(guidesDir)
    .filter((file) => file.endsWith('.md'))
    .map((file) => ({ file, markdown: readFileSync(join(guidesDir, file), 'utf8') }));

const edgeCases: Record<string, string> = {
    'script and iframe': 'hi <iframe srcdoc="<script>alert(1)</script>"></iframe> <script>alert(2)</script> there',
    'event handlers and style':
        '<img src="https://e.com/a.png" onerror="x()" style="width:9px"> <div onclick="y()" style="position:fixed">c</div>',
    'dangerous links':
        '[a](javascript:alert(1)) [b](data:text/html,<b>x</b>) [c](vbscript:x) <a href="JaVaScRiPt:alert(1)">d</a>',
    'safe and relative links':
        '[web](https://example.com/a?b=1#c) [mail](mailto:a@b.co) [rel](/docs/x) [hash](#top) [q](?x=1) [tel](tel:+123)',
    images: '![alt](https://example.com/a.png "title") ![rel](/img/a.png) ![bad](javascript:x)',
    'table with inline html': '| a | b |\n| :-- | --: |\n| <u>u</u> | <mark>m</mark> |\n| `c` | **b** |',
    'task list': '- [x] done\n- [ ] todo\n  - [x] nested',
    'toolbar tags': 'H<sub>2</sub>O x<sup>2</sup> <u>under</u> <mark>mark</mark> a<br>b',
    'code and quotes': '```ts\nconst a = 1;\n```\n\n> quote\n\n    indented\n\n`inline`',
    'gfm extras': '~~strike~~ https://auto.link and www.example.com\n\nfootnote[^1]\n\n[^1]: the note',
    'html comment and unknown tag': '<!-- hidden --> <custom-tag attr="1">x</custom-tag> <p align="center">p</p>',
    'unicode and entities': 'café — &amp; &lt;b&gt; 😀 مرحبا',
    empty: '',
    'whitespace only': '   \n\n  ',
};

describe('markdown worker pipeline renders exactly what react-markdown rendered', () => {
    it.each(guides)('guide $file', ({ markdown }) => {
        expect(viaTree(markdown)).toBe(reference(markdown));
    });

    it.each(Object.entries(edgeCases))('%s', (_name, markdown) => {
        expect(viaTree(markdown)).toBe(reference(markdown));
    });

    it.each(guides)('can clone the parsed $file for postMessage', ({ markdown }) => {
        expect(viaWorkerRoundTrip(markdown)).toBe(reference(markdown));
    });

    it.each(Object.entries(edgeCases))('can clone a parsed edge case for postMessage: %s', (_name, markdown) => {
        expect(viaWorkerRoundTrip(markdown)).toBe(reference(markdown));
    });

    it.each(guides)('sends no source positions for $file', ({ markdown }) => {
        const hasPosition = (node: unknown): boolean => {
            if (!node || typeof node !== 'object') return false;
            const record = node as { position?: unknown; children?: unknown[] };
            return 'position' in record || (record.children ?? []).some(hasPosition);
        };
        expect(hasPosition(parseMarkdown(markdown))).toBe(false);
    });

    it('treats urls the way react-markdown does', () => {
        const urls = [
            'https://a.co',
            'http://a.co/x?y=1',
            'mailto:a@b.co',
            'xmpp:a@b.co',
            'irc://x/y',
            'ircs://x/y',
            'tel:+1',
            'javascript:alert(1)',
            'JAVASCRIPT:alert(1)',
            'data:text/html,x',
            '/relative/path',
            '#anchor',
            '?query=1',
            'path/with:colon',
            'a/b?c:d',
            '',
            'ftp://x',
        ];
        for (const url of urls) expect(transformUrl(url)).toBe(defaultUrlTransform(url));
    });
});

class FakeWorker {
    static instances: FakeWorker[] = [];
    onmessage: ((event: { data: MarkdownWorkerResponse }) => void) | null = null;
    onerror: (() => void) | null = null;
    posted: { id: number; content: string }[] = [];
    terminated = false;
    url: URL;
    options?: WorkerOptions;

    constructor(url: URL, options?: WorkerOptions) {
        this.url = url;
        this.options = options;
        FakeWorker.instances.push(this);
    }

    postMessage(message: { id: number; content: string }) {
        this.posted.push(message);
    }

    terminate() {
        this.terminated = true;
    }

    reply(response: MarkdownWorkerResponse) {
        this.onmessage?.({ data: response });
    }
}

const largeMarkdown = (seed: string) =>
    `# ${seed}\n\n${`Paragraph with **bold** text and a [link](https://example.com). `.repeat(80)}`;

async function loadClient() {
    vi.resetModules();
    return import('components/MarkdownEditor/markdownClient');
}

describe('markdown client', () => {
    beforeEach(() => {
        FakeWorker.instances = [];
        vi.stubGlobal('Worker', FakeWorker);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('parses small documents on the main thread without starting a worker', async () => {
        const client = await loadClient();
        const tree = await client.loadMarkdownTree('**small**');
        expect(renderToStaticMarkup(renderMarkdownTree(tree, components))).toBe(reference('**small**'));
        expect(FakeWorker.instances).toHaveLength(0);
    });

    it('sends large documents to the worker and resolves with its answer', async () => {
        const client = await loadClient();
        const markdown = largeMarkdown('doc');
        const promise = client.loadMarkdownTree(markdown);
        const [worker] = FakeWorker.instances;
        expect(worker!.posted).toHaveLength(1);
        expect(worker!.posted[0]!.content).toBe(markdown);
        expect(worker!.options).toEqual({ type: 'module' });

        const tree = parseMarkdown(markdown);
        worker!.reply({ id: worker!.posted[0]!.id, tree });
        expect(await promise).toBe(tree);
    });

    it('remembers a processed document and does not ask the worker twice', async () => {
        const client = await loadClient();
        const markdown = largeMarkdown('cached');
        const first = client.loadMarkdownTree(markdown);
        const worker = FakeWorker.instances[0]!;
        worker.reply({ id: worker.posted[0]!.id, tree: parseMarkdown(markdown) });
        const tree = await first;

        expect(client.getCachedMarkdownTree(markdown)).toBe(tree);
        expect(await client.loadMarkdownTree(markdown)).toBe(tree);
        expect(worker.posted).toHaveLength(1);
    });

    it('shares one request between callers asking for the same document at once', async () => {
        const client = await loadClient();
        const markdown = largeMarkdown('shared');
        const a = client.loadMarkdownTree(markdown);
        const b = client.loadMarkdownTree(markdown);
        const worker = FakeWorker.instances[0]!;
        expect(worker.posted).toHaveLength(1);

        const tree = parseMarkdown(markdown);
        worker.reply({ id: worker.posted[0]!.id, tree });
        expect(await a).toBe(tree);
        expect(await b).toBe(tree);
    });

    it('matches answers to requests even when they come back out of order', async () => {
        const client = await loadClient();
        const first = largeMarkdown('first');
        const second = largeMarkdown('second');
        const a = client.loadMarkdownTree(first);
        const b = client.loadMarkdownTree(second);
        const worker = FakeWorker.instances[0]!;
        const treeA = parseMarkdown(first);
        const treeB = parseMarkdown(second);

        worker.reply({ id: worker.posted[1]!.id, tree: treeB });
        worker.reply({ id: worker.posted[0]!.id, tree: treeA });
        expect(await a).toBe(treeA);
        expect(await b).toBe(treeB);
        expect(FakeWorker.instances).toHaveLength(1);
    });

    it('falls back to the main thread when the worker reports an error', async () => {
        const client = await loadClient();
        const markdown = largeMarkdown('broken');
        const promise = client.loadMarkdownTree(markdown);
        const worker = FakeWorker.instances[0]!;
        worker.reply({ id: worker.posted[0]!.id, error: 'boom' });

        expect(renderToStaticMarkup(renderMarkdownTree(await promise, components))).toBe(reference(markdown));
    });

    it('falls back when the worker crashes, and starts a fresh worker for the next document', async () => {
        const client = await loadClient();
        const markdown = largeMarkdown('crash');
        const promise = client.loadMarkdownTree(markdown);
        const worker = FakeWorker.instances[0]!;
        worker.onerror?.();

        expect(renderToStaticMarkup(renderMarkdownTree(await promise, components))).toBe(reference(markdown));
        expect(worker.terminated).toBe(true);

        void client.loadMarkdownTree(largeMarkdown('next'));
        expect(FakeWorker.instances).toHaveLength(2);
    });

    it('parses on the main thread when workers are not available', async () => {
        vi.unstubAllGlobals();
        vi.stubGlobal('Worker', undefined);
        const client = await loadClient();
        const markdown = largeMarkdown('no worker');
        const tree = await client.loadMarkdownTree(markdown);
        expect(renderToStaticMarkup(renderMarkdownTree(tree, components))).toBe(reference(markdown));
    });

    it('falls back when the worker cannot be created', async () => {
        class Throwing {
            constructor() {
                throw new Error('blocked');
            }
        }
        vi.stubGlobal('Worker', Throwing);
        const client = await loadClient();
        const markdown = largeMarkdown('blocked');
        const tree = await client.loadMarkdownTree(markdown);
        expect(renderToStaticMarkup(renderMarkdownTree(tree, components))).toBe(reference(markdown));
    });

    it('keeps the most recently used documents and drops the oldest', async () => {
        const client = await loadClient();
        const docs = Array.from({ length: 17 }, (_, i) => largeMarkdown(`doc ${i}`));
        for (const doc of docs) {
            const promise = client.loadMarkdownTree(doc);
            const worker = FakeWorker.instances[0]!;
            worker.reply({ id: worker.posted[worker.posted.length - 1]!.id, tree: parseMarkdown(doc) });
            await promise;
        }

        expect(client.getCachedMarkdownTree(docs[0]!)).toBeUndefined();
        expect(client.getCachedMarkdownTree(docs[16]!)).toBeDefined();
        expect(client.getCachedMarkdownTree(docs[1]!)).toBeDefined();
    });

    it('preloads large documents and ignores small ones', async () => {
        const client = await loadClient();
        await client.preloadMarkdown('tiny');
        expect(FakeWorker.instances).toHaveLength(0);

        const markdown = largeMarkdown('preload');
        const done = client.preloadMarkdown(markdown);
        const worker = FakeWorker.instances[0]!;
        worker.reply({ id: worker.posted[0]!.id, tree: parseMarkdown(markdown) });
        await done;
        expect(client.getCachedMarkdownTree(markdown)).toBeDefined();
    });

    it('draws only documents above the size threshold through the worker', async () => {
        const client = await loadClient();
        expect(client.isLargeMarkdown('x'.repeat(client.MARKDOWN_WORKER_MIN_LENGTH - 1))).toBe(false);
        expect(client.isLargeMarkdown('x'.repeat(client.MARKDOWN_WORKER_MIN_LENGTH))).toBe(true);
    });
});

describe('markdown worker entry', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.doUnmock('components/MarkdownEditor/markdownPipeline');
    });

    async function loadWorker() {
        const posted: unknown[] = [];
        const scope = {
            onmessage: null as ((event: { data: { id: number; content: string } }) => void) | null,
            postMessage: (message: unknown) => posted.push(message),
        };
        vi.stubGlobal('self', scope);
        vi.resetModules();
        await import('components/MarkdownEditor/markdown.worker');
        return { scope, posted };
    }

    it('answers each request with the parsed tree under the same id', async () => {
        const { scope, posted } = await loadWorker();
        scope.onmessage!({ data: { id: 7, content: '# Title\n\ntext' } });
        expect(posted).toHaveLength(1);
        expect(posted[0]).toMatchObject({ id: 7 });
        const { tree } = posted[0] as { tree: Parameters<typeof renderMarkdownTree>[0] };
        expect(renderToStaticMarkup(renderMarkdownTree(tree, components))).toBe(reference('# Title\n\ntext'));
    });

    it('reports a failure instead of staying silent', async () => {
        vi.doMock('components/MarkdownEditor/markdownPipeline', () => ({
            parseMarkdown: () => {
                throw new Error('cannot parse');
            },
        }));
        const { scope, posted } = await loadWorker();
        scope.onmessage!({ data: { id: 3, content: 'x' } });
        expect(posted).toEqual([{ id: 3, error: 'cannot parse' }]);
    });
});

describe('MarkdownBody', () => {
    beforeEach(() => {
        vi.stubGlobal('Worker', undefined);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('renders small documents straight away', () => {
        const html = renderToStaticMarkup(createElement(MarkdownBody, { markdown: '**hi**', components }));
        expect(html).toBe('<p><strong>hi</strong></p>');
    });

    it('leaves a large document empty until its tree has arrived', async () => {
        vi.resetModules();
        const { default: Body } = await import('components/MarkdownEditor/MarkdownBody');
        const html = renderToStaticMarkup(createElement(Body, { markdown: largeMarkdown('pending'), components }));
        expect(html).toBe('');
    });

    it('renders a large document immediately once its tree is cached', async () => {
        vi.resetModules();
        const client = await import('components/MarkdownEditor/markdownClient');
        const { default: Body } = await import('components/MarkdownEditor/MarkdownBody');
        const markdown = largeMarkdown('ready');
        await client.preloadMarkdown(markdown);

        const html = renderToStaticMarkup(createElement(Body, { markdown, components }));
        expect(html).toBe(reference(markdown));
    });
});
