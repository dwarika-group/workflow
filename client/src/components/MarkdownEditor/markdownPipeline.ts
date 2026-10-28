import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { urlAttributes } from 'html-url-attributes';
import type { Options as SanitizeSchema } from 'rehype-sanitize';

export const MARKDOWN_SANITIZE_SCHEMA: SanitizeSchema = {
    ...defaultSchema,
    tagNames: [...(defaultSchema.tagNames ?? []), 'u', 'mark'],
};

const SAFE_PROTOCOL = /^(https?|ircs?|mailto|xmpp)$/i;

export function transformUrl(value: string): string {
    const colon = value.indexOf(':');
    const questionMark = value.indexOf('?');
    const numberSign = value.indexOf('#');
    const slash = value.indexOf('/');

    if (
        colon === -1 ||
        (slash !== -1 && colon > slash) ||
        (questionMark !== -1 && colon > questionMark) ||
        (numberSign !== -1 && colon > numberSign) ||
        SAFE_PROTOCOL.test(value.slice(0, colon))
    ) {
        return value;
    }

    return '';
}

interface TreeNode {
    type: string;
    tagName?: string;
    properties?: Record<string, unknown>;
    position?: unknown;
    children?: TreeNode[];
}

function finalizeNode(node: TreeNode) {
    delete node.position;
    if (node.type === 'element' && node.properties) {
        for (const [key, elements] of Object.entries(urlAttributes)) {
            if (!Object.hasOwn(node.properties, key)) continue;
            if (elements === null || elements.includes(node.tagName ?? '')) {
                node.properties[key] = transformUrl(String(node.properties[key] || ''));
            }
        }
    }
    node.children?.forEach(finalizeNode);
}

const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA);

export type MarkdownTree = ReturnType<typeof processor.runSync>;

export function parseMarkdown(content: string): MarkdownTree {
    const tree = processor.runSync(processor.parse(content));
    finalizeNode(tree as unknown as TreeNode);
    return tree;
}
