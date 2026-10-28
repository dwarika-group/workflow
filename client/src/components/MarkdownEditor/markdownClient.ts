import { parseMarkdown } from './markdownPipeline';
import type { MarkdownTree } from './markdownPipeline';
import type { MarkdownWorkerRequest, MarkdownWorkerResponse } from './MarkdownEditor.types';

export const MARKDOWN_WORKER_MIN_LENGTH = 4000;

const CACHE_LIMIT = 16;

interface PendingRequest {
    resolve: (tree: MarkdownTree) => void;
    reject: (error: Error) => void;
}

const cache = new Map<string, MarkdownTree>();
const inflight = new Map<string, Promise<MarkdownTree>>();
const pending = new Map<number, PendingRequest>();

let worker: Worker | null = null;
let nextRequestId = 0;

export const isLargeMarkdown = (content: string): boolean => content.length >= MARKDOWN_WORKER_MIN_LENGTH;

export function getCachedMarkdownTree(content: string): MarkdownTree | undefined {
    const tree = cache.get(content);
    if (tree) {
        cache.delete(content);
        cache.set(content, tree);
    }
    return tree;
}

function remember(content: string, tree: MarkdownTree) {
    cache.delete(content);
    cache.set(content, tree);
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
}

function failPending(error: Error) {
    pending.forEach(({ reject }) => reject(error));
    pending.clear();
}

function spawnWorker(): Worker | null {
    if (typeof Worker === 'undefined') return null;
    try {
        const instance = new Worker(new URL('./markdown.worker.ts', import.meta.url), { type: 'module' });
        instance.onmessage = ({ data }: MessageEvent<MarkdownWorkerResponse>) => {
            const request = pending.get(data.id);
            if (!request) return;
            pending.delete(data.id);
            if ('error' in data) request.reject(new Error(data.error));
            else request.resolve(data.tree);
        };
        instance.onerror = () => {
            failPending(new Error('Markdown worker failed'));
            instance.terminate();
            if (worker === instance) worker = null;
        };
        return instance;
    } catch {
        return null;
    }
}

function requestFromWorker(content: string): Promise<MarkdownTree> | null {
    worker ??= spawnWorker();
    const target = worker;
    if (!target) return null;
    const id = nextRequestId++;
    return new Promise<MarkdownTree>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        target.postMessage({ id, content } satisfies MarkdownWorkerRequest);
    });
}

async function resolveTree(content: string): Promise<MarkdownTree> {
    const request = isLargeMarkdown(content) ? requestFromWorker(content) : null;
    if (!request) return parseMarkdown(content);
    try {
        return await request;
    } catch {
        return parseMarkdown(content);
    }
}

export function loadMarkdownTree(content: string): Promise<MarkdownTree> {
    const cached = getCachedMarkdownTree(content);
    if (cached) return Promise.resolve(cached);
    const running = inflight.get(content);
    if (running) return running;
    const task = resolveTree(content)
        .then((tree) => {
            remember(content, tree);
            return tree;
        })
        .finally(() => {
            inflight.delete(content);
        });
    inflight.set(content, task);
    return task;
}

export function preloadMarkdown(content: string): Promise<void> {
    if (!isLargeMarkdown(content)) return Promise.resolve();
    return loadMarkdownTree(content).then(
        () => undefined,
        () => undefined,
    );
}
