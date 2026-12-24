import { common, createLowlight } from 'lowlight';

export const syntaxLowlight = createLowlight(common);

export const SYNTAX_COLORS_SX = {
    '& code :is(.hljs-comment, .hljs-quote, .hljs-meta)': { color: 'text.secondary' },
    '& code :is(.hljs-tag, .hljs-name, .hljs-type, .hljs-built_in)': { color: 'info.main' },
    '& code :is(.hljs-keyword, .hljs-selector-tag, .hljs-attr, .hljs-attribute)': { color: 'warning.main' },
    '& code :is(.hljs-string, .hljs-regexp, .hljs-addition)': { color: 'success.main' },
    '& code :is(.hljs-number, .hljs-literal, .hljs-symbol, .hljs-variable)': { color: 'secondary.main' },
    '& code :is(.hljs-title, .hljs-function, .hljs-selector-class)': { color: 'primary.main' },
    '& code :is(.hljs-deletion, .hljs-invalid)': { color: 'error.main' },
} as const;
