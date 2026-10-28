import { useEffect, useState } from 'react';
import { getCachedMarkdownTree, loadMarkdownTree } from './markdownClient';
import type { MarkdownTree } from './markdownPipeline';

export function useMarkdownTree(content: string): MarkdownTree | null {
    const [loaded, setLoaded] = useState<{ content: string; tree: MarkdownTree } | null>(null);
    const cached = content ? getCachedMarkdownTree(content) : undefined;

    useEffect(() => {
        if (!content || cached) return;
        let cancelled = false;
        loadMarkdownTree(content)
            .then((tree) => {
                if (!cancelled) setLoaded({ content, tree });
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [content, cached]);

    if (cached) return cached;
    return loaded && loaded.content === content ? loaded.tree : null;
}
