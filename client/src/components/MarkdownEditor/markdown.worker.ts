import { parseMarkdown } from './markdownPipeline';
import type { MarkdownWorkerRequest, MarkdownWorkerResponse } from './MarkdownEditor.types';

interface MarkdownWorkerScope {
    onmessage: ((event: MessageEvent<MarkdownWorkerRequest>) => void) | null;
    postMessage: (message: MarkdownWorkerResponse) => void;
}

const scope = self as unknown as MarkdownWorkerScope;

scope.onmessage = ({ data }) => {
    try {
        scope.postMessage({ id: data.id, tree: parseMarkdown(data.content) });
    } catch (error) {
        scope.postMessage({
            id: data.id,
            error: error instanceof Error ? error.message : 'Failed to process markdown',
        });
    }
};
