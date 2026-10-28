import { useMemo } from 'react';
import type { ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import type { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import type { PluggableList } from 'unified';
import { isLargeMarkdown } from './markdownClient';
import { MARKDOWN_SANITIZE_SCHEMA } from './markdownPipeline';
import { renderMarkdownTree } from './markdownRender';
import { useMarkdownTree } from './useMarkdownTree';

const REMARK_PLUGINS: PluggableList = [remarkGfm];
const REHYPE_PLUGINS: PluggableList = [rehypeRaw, [rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA]];

interface MarkdownBodyProps {
    markdown: string;
    components: Components;
}

export default function MarkdownBody({ markdown, components }: MarkdownBodyProps): ReactNode {
    const large = isLargeMarkdown(markdown);
    const tree = useMarkdownTree(large ? markdown : '');

    return useMemo(() => {
        if (!large) {
            return (
                <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={REHYPE_PLUGINS} components={components}>
                    {markdown}
                </ReactMarkdown>
            );
        }
        return tree ? renderMarkdownTree(tree, components) : null;
    }, [large, markdown, tree, components]);
}
