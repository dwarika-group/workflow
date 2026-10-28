import type { ReactNode } from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { toJsxRuntime } from 'hast-util-to-jsx-runtime';
import type { Components } from 'react-markdown';
import type { MarkdownTree } from './markdownPipeline';

export function renderMarkdownTree(tree: MarkdownTree, components: Components): ReactNode {
    return toJsxRuntime(tree, {
        Fragment,
        components,
        ignoreInvalidStyle: true,
        jsx,
        jsxs,
        passKeys: true,
        passNode: true,
    });
}
